import mongoose, { ClientSession, Types } from "mongoose";
import {
    BumpedMove,
    CandidateBooking,
    ResourceSpec,
    ScheduledBooking,
    findBookingConflicts as findSharedConflicts,
    getUniqueResourceIds,
    simulateCascade
} from "@ot-broker/scheduling-rules";

import Resource from "../resources/models/Resource.model";
import { ResourceStatus, ResourceType } from "../resources/resource.types";
import Booking, { IBooking } from "./models/Booking.model";
import { BookingPriority, BookingStatus } from "./booking.types";
import Idempotency, {
    IdempotencyStatus
} from "../idempotency/models/Idempotency.model";
import { generateRequestHash } from "../../utils/canonical.util";
import { ApiError } from "../../utils/ApiError";
import { UserRole } from "../users/user.types";
import { Permission } from "../permissions/permission.types";
import { appendAuditEvent } from "../audit/audit.service";
import { AuditEventType } from "../audit/audit.types";
import { notificationBus } from "../notifications/notification.service";

export interface BookingResourceInput {
    theatreId: string;
    surgeonId: string;
    anaesthetistId: string;
    equipmentKitId: string;
}

export interface CreateBookingInput extends BookingResourceInput {
    patientReference: string;
    surgeryName: string;
    startTime: Date;
    endTime: Date;
    priority: BookingPriority;
}

export interface ActorContext {
    userId: string;
    roles: UserRole[];
    isAdmin?: boolean;
    permissions?: Permission[];
}

const hasEmergencyPower = (actor: ActorContext): boolean => {
    if (actor.isAdmin) return true;
    if (actor.permissions) {
        return actor.permissions.includes(Permission.BOOKINGS_EMERGENCY);
    }
    return actor.roles.includes(UserRole.EMERGENCY_COORDINATOR);
};

export interface IdempotencyInput {
    userId: string;
    key: string;
}

const HOLD_DURATION_MS = 10 * 60 * 1000;

const toResourceSpecMap = async (
    session?: ClientSession
): Promise<Map<string, ResourceSpec>> => {
    const query = Resource.find({ status: ResourceStatus.ACTIVE });
    if (session) {
        query.session(session);
    }
    const resources = await query.lean();

    const map = new Map<string, ResourceSpec>();
    for (const r of resources) {
        map.set(r._id.toString(), {
            id: r._id.toString(),
            name: r.name,
            type: r.type,
            turnoverBufferMinutes: r.turnoverBufferMinutes
        });
    }
    return map;
};

const toScheduledBookings = (docs: IBooking[]): ScheduledBooking[] => {
    return docs.map((doc) => ({
        id: doc._id.toString(),
        patientReference: doc.patientReference,
        surgeryName: doc.surgeryName,
        theatreId: doc.theatreId.toString(),
        surgeonId: doc.surgeonId.toString(),
        anaesthetistId: doc.anaesthetistId.toString(),
        equipmentKitId: doc.equipmentKitId.toString(),
        startMs: doc.startTime.getTime(),
        endMs: doc.endTime.getTime(),
        priority: doc.priority,
        status: doc.status,
        holdExpiresAtMs: doc.holdExpiresAt
            ? doc.holdExpiresAt.getTime()
            : undefined
    }));
};

/**
 * Validates the four resource assignments.
 * Supports double-hatting: a surgeon may also be assigned as the anaesthetist
 * (`surgeonId === anaesthetistId`), in which case they are deduplicated.
 */
const validateBookingResources = async (
    input: BookingResourceInput,
    session?: ClientSession
): Promise<Map<string, ResourceSpec>> => {
    const uniqueIds = getUniqueResourceIds(input);

    const query = Resource.find({ _id: { $in: uniqueIds } });
    if (session) {
        query.session(session);
    }
    const resources = await query;

    if (resources.length !== uniqueIds.length) {
        throw new ApiError(400, "One or more resources do not exist");
    }

    const resourceMap = new Map(
        resources.map((r) => [r._id.toString(), r])
    );

    const checkRole = (
        id: string,
        expectedTypes: ResourceType[],
        label: string
    ) => {
        const res = resourceMap.get(id);
        if (!res || !expectedTypes.includes(res.type)) {
            throw new ApiError(400, `Invalid resource selected for ${label}`);
        }
        if (res.status !== ResourceStatus.ACTIVE) {
            throw new ApiError(409, `${res.name} is not currently active`);
        }
    };

    checkRole(input.theatreId, [ResourceType.THEATRE], "THEATRE");
    checkRole(input.surgeonId, [ResourceType.SURGEON], "SURGEON");
    // Double-hat: a surgeon may also act as anaesthetist if same ID is passed.
    checkRole(
        input.anaesthetistId,
        input.anaesthetistId === input.surgeonId
            ? [ResourceType.SURGEON, ResourceType.ANAESTHETIST]
            : [ResourceType.ANAESTHETIST],
        "ANAESTHETIST"
    );
    checkRole(
        input.equipmentKitId,
        [ResourceType.EQUIPMENT_KIT],
        "EQUIPMENT_KIT"
    );

    const specMap = new Map<string, ResourceSpec>();
    for (const r of resources) {
        specMap.set(r._id.toString(), {
            id: r._id.toString(),
            name: r.name,
            type: r.type,
            turnoverBufferMinutes: r.turnoverBufferMinutes
        });
    }
    return specMap;
};

/**
 * Acquires deterministic write locks on resources in sorted ID order to prevent deadlocks.
 */
const acquireResourceLocks = async (
    resourceIds: string[],
    session: ClientSession
): Promise<void> => {
    const sortedIds = [...new Set(resourceIds)].sort();

    for (const id of sortedIds) {
        const result = await Resource.updateOne(
            { _id: new Types.ObjectId(id) },
            { $inc: { lockVersion: 1 } },
            { session }
        );

        if (result.matchedCount !== 1) {
            throw new ApiError(404, `Resource ${id} not found`);
        }
    }
};

/**
 * Lazily marks any expired holds as EXPIRED and appends EXPIRE audit events.
 */
const expireStaleHolds = async (
    serverNow: Date,
    actorId: string,
    session?: ClientSession
): Promise<string[]> => {
    const query = Booking.find({
        status: BookingStatus.HELD,
        holdExpiresAt: { $lte: serverNow }
    });
    if (session) {
        query.session(session);
    }
    const staleHolds = await query;

    if (staleHolds.length === 0) {
        return [];
    }

    const expiredIds: string[] = [];

    for (const hold of staleHolds) {
        const updateQuery = Booking.updateOne(
            {
                _id: hold._id,
                status: BookingStatus.HELD,
                version: hold.version
            },
            {
                $set: { status: BookingStatus.EXPIRED },
                $inc: { version: 1 }
            }
        );
        if (session) {
            updateQuery.session(session);
        }
        const res = await updateQuery;

        if (res.modifiedCount === 1) {
            expiredIds.push(hold._id.toString());
            if (session) {
                await appendAuditEvent(
                    {
                        eventType: AuditEventType.EXPIRE,
                        bookingId: hold._id.toString(),
                        actorId,
                        timestamp: serverNow,
                        payload: {
                            reason: "Hold TTL expired",
                            holdExpiresAt: hold.holdExpiresAt
                        }
                    },
                    session
                );
            }
        }
    }

    return expiredIds;
};

const getExistingIdempotencyResponse = async (
    userId: string,
    key: string,
    requestHash: string
) => {
    const record = await Idempotency.findOne({
        userId: new Types.ObjectId(userId),
        key
    });

    if (!record) {
        return null;
    }

    if (record.requestHash !== requestHash) {
        throw new ApiError(
            409,
            "Idempotency-Key was already used with a different request body"
        );
    }

    if (
        record.status !== IdempotencyStatus.COMPLETED ||
        !record.responseBody ||
        !record.responseStatus
    ) {
        throw new ApiError(
            409,
            "A request with this Idempotency-Key is still processing"
        );
    }

    return {
        responseStatus: record.responseStatus,
        responseBody: record.responseBody,
        replayed: true
    };
};

const applyCascadeMoves = async (
    moves: BumpedMove[],
    actorId: string,
    serverNow: Date,
    session: ClientSession
): Promise<void> => {
    for (const move of moves) {
        if (move.outcome === "RESCHEDULED" && move.newStartMs && move.newEndMs) {
            const newStart = new Date(move.newStartMs);
            const newEnd = new Date(move.newEndMs);

            const updated = await Booking.updateOne(
                { _id: new Types.ObjectId(move.bookingId) },
                {
                    $set: {
                        startTime: newStart,
                        endTime: newEnd
                    },
                    $inc: { version: 1 }
                },
                { session }
            );

            if (updated.modifiedCount !== 1) {
                throw new ApiError(
                    409,
                    `Failed to reschedule bumped booking ${move.bookingId}`
                );
            }

            await appendAuditEvent(
                {
                    eventType: AuditEventType.BUMP,
                    bookingId: move.bookingId,
                    actorId,
                    timestamp: serverNow,
                    payload: {
                        depth: move.depth,
                        originalStartTime: new Date(move.originalStartMs),
                        originalEndTime: new Date(move.originalEndMs),
                        outcome: "RESCHEDULED"
                    }
                },
                session
            );

            await appendAuditEvent(
                {
                    eventType: AuditEventType.RESCHEDULE,
                    bookingId: move.bookingId,
                    actorId,
                    timestamp: serverNow,
                    payload: {
                        startTime: newStart,
                        endTime: newEnd,
                        delayMinutes: move.delayMinutes,
                        reason: "Auto-rescheduled due to higher-priority preemption"
                    }
                },
                session
            );
        } else {
            await Booking.updateOne(
                { _id: new Types.ObjectId(move.bookingId) },
                {
                    $set: { status: BookingStatus.NEEDS_MANUAL_ACTION },
                    $inc: { version: 1 }
                },
                { session }
            );

            await appendAuditEvent(
                {
                    eventType: AuditEventType.BUMP,
                    bookingId: move.bookingId,
                    actorId,
                    timestamp: serverNow,
                    payload: {
                        depth: move.depth,
                        originalStartTime: new Date(move.originalStartMs),
                        originalEndTime: new Date(move.originalEndMs),
                        outcome: "NEEDS_MANUAL_ACTION"
                    }
                },
                session
            );
        }
    }
};

export const createBookingHold = async (
    input: CreateBookingInput,
    actor: ActorContext,
    idempotencyInput: IdempotencyInput
) => {
    if (
        input.priority === BookingPriority.EMERGENCY &&
        !hasEmergencyPower(actor)
    ) {
        throw new ApiError(
            403,
            "Only EMERGENCY_COORDINATOR can create EMERGENCY holds or bookings"
        );
    }

    const requestHash = generateRequestHash({ op: "HOLD", ...input });

    const existingResponse = await getExistingIdempotencyResponse(
        idempotencyInput.userId,
        idempotencyInput.key,
        requestHash
    );
    if (existingResponse) {
        return existingResponse;
    }

    const session = await mongoose.startSession();

    try {
        let transactionResponse: {
            responseStatus: number;
            responseBody: Record<string, unknown>;
            replayed: boolean;
        } | null = null;

        let createdBookingObj: Record<string, unknown> | null = null;

        await session.withTransaction(
            async () => {
                const [idempotencyRecord] = await Idempotency.create(
                    [
                        {
                            userId: new Types.ObjectId(idempotencyInput.userId),
                            key: idempotencyInput.key,
                            requestHash,
                            status: IdempotencyStatus.PROCESSING
                        }
                    ],
                    { session }
                );

                if (!idempotencyRecord) {
                    throw new ApiError(500, "Failed to create idempotency record");
                }

                const uniqueIds = getUniqueResourceIds(input);
                await acquireResourceLocks(uniqueIds, session);

                const specMap = await validateBookingResources(input, session);
                const serverNow = new Date();

                await expireStaleHolds(serverNow, actor.userId, session);

                const activeDocs = await Booking.find({
                    $or: [
                        { status: BookingStatus.CONFIRMED },
                        {
                            status: BookingStatus.HELD,
                            holdExpiresAt: { $gt: serverNow }
                        }
                    ]
                }).session(session);

                const conflicts = findSharedConflicts(
                    {
                        patientReference: input.patientReference,
                        surgeryName: input.surgeryName,
                        theatreId: input.theatreId,
                        surgeonId: input.surgeonId,
                        anaesthetistId: input.anaesthetistId,
                        equipmentKitId: input.equipmentKitId,
                        startMs: input.startTime.getTime(),
                        endMs: input.endTime.getTime(),
                        priority: input.priority
                    },
                    toScheduledBookings(activeDocs),
                    specMap,
                    serverNow.getTime()
                );

                if (conflicts.length > 0) {
                    throw new ApiError(
                        409,
                        `Resources are unavailable: ${conflicts
                            .map((c) => `${c.resourceName} (${c.bookingId})`)
                            .join("; ")}`
                    );
                }

                const holdExpiresAt = new Date(
                    serverNow.getTime() + HOLD_DURATION_MS
                );

                const [booking] = await Booking.create(
                    [
                        {
                            patientReference: input.patientReference,
                            surgeryName: input.surgeryName,
                            theatreId: input.theatreId,
                            surgeonId: input.surgeonId,
                            anaesthetistId: input.anaesthetistId,
                            equipmentKitId: input.equipmentKitId,
                            startTime: input.startTime,
                            endTime: input.endTime,
                            priority: input.priority,
                            status: BookingStatus.HELD,
                            holdExpiresAt,
                            version: 0
                        }
                    ],
                    { session }
                );

                if (!booking) {
                    throw new ApiError(500, "Hold creation failed");
                }

                await appendAuditEvent(
                    {
                        eventType: AuditEventType.HOLD,
                        bookingId: booking._id.toString(),
                        actorId: actor.userId,
                        timestamp: serverNow,
                        payload: {
                            patientReference: booking.patientReference,
                            surgeryName: booking.surgeryName,
                            theatreId: booking.theatreId,
                            surgeonId: booking.surgeonId,
                            anaesthetistId: booking.anaesthetistId,
                            equipmentKitId: booking.equipmentKitId,
                            startTime: booking.startTime,
                            endTime: booking.endTime,
                            priority: booking.priority,
                            holdExpiresAt
                        }
                    },
                    session
                );

                createdBookingObj = booking.toObject() as unknown as Record<string, unknown>;
                const responseBody = {
                    success: true,
                    message: "10-minute booking hold created",
                    data: createdBookingObj
                };

                await Idempotency.updateOne(
                    {
                        _id: idempotencyRecord._id,
                        status: IdempotencyStatus.PROCESSING
                    },
                    {
                        $set: {
                            status: IdempotencyStatus.COMPLETED,
                            responseStatus: 201,
                            responseBody
                        }
                    },
                    { session }
                );

                transactionResponse = {
                    responseStatus: 201,
                    responseBody,
                    replayed: false
                };
            },
            {
                readConcern: { level: "snapshot" },
                writeConcern: { w: "majority" },
                readPreference: "primary"
            }
        );

        if (!transactionResponse) {
            throw new ApiError(500, "Hold transaction did not complete");
        }

        if (createdBookingObj) {
            notificationBus.emitRealtime("HOLD_CREATED", {
                booking: createdBookingObj
            });
        }

        return transactionResponse;
    } catch (error) {
        const isDuplicateKey =
            typeof error === "object" &&
            error !== null &&
            "code" in error &&
            (error as { code: number }).code === 11000;

        if (isDuplicateKey) {
            const replay = await getExistingIdempotencyResponse(
                idempotencyInput.userId,
                idempotencyInput.key,
                requestHash
            );
            if (replay) {
                return replay;
            }
        }

        throw error;
    } finally {
        await session.endSession();
    }
};

export const confirmBookingHold = async (
    holdId: string,
    actor: ActorContext,
    expectedVersion?: number
) => {
    const session = await mongoose.startSession();

    try {
        let expiredHold = false;
        let confirmedObj: Record<string, unknown> | null = null;

        await session.withTransaction(
            async () => {
                const hold = await Booking.findById(holdId).session(session);
                if (!hold) {
                    throw new ApiError(404, "Hold not found");
                }

                if (hold.status !== BookingStatus.HELD) {
                    throw new ApiError(
                        409,
                        `Hold cannot be confirmed from status ${hold.status}`
                    );
                }

                if (
                    expectedVersion !== undefined &&
                    hold.version !== expectedVersion
                ) {
                    throw new ApiError(
                        409,
                        "Optimistic concurrency conflict: hold was modified"
                    );
                }

                const serverNow = new Date();
                const uniqueIds = getUniqueResourceIds({
                    theatreId: hold.theatreId.toString(),
                    surgeonId: hold.surgeonId.toString(),
                    anaesthetistId: hold.anaesthetistId.toString(),
                    equipmentKitId: hold.equipmentKitId.toString()
                });
                await acquireResourceLocks(uniqueIds, session);

                if (!hold.holdExpiresAt || hold.holdExpiresAt <= serverNow) {
                    await Booking.updateOne(
                        { _id: hold._id, version: hold.version },
                        {
                            $set: { status: BookingStatus.EXPIRED },
                            $inc: { version: 1 }
                        },
                        { session }
                    );

                    await appendAuditEvent(
                        {
                            eventType: AuditEventType.EXPIRE,
                            bookingId: hold._id.toString(),
                            actorId: actor.userId,
                            timestamp: serverNow,
                            payload: {
                                reason: "Hold expired during confirm request",
                                holdExpiresAt: hold.holdExpiresAt
                            }
                        },
                        session
                    );

                    expiredHold = true;
                    return;
                }

                const updated = await Booking.findOneAndUpdate(
                    {
                        _id: hold._id,
                        status: BookingStatus.HELD,
                        version: hold.version
                    },
                    {
                        $set: { status: BookingStatus.CONFIRMED },
                        $unset: { holdExpiresAt: "" },
                        $inc: { version: 1 }
                    },
                    { new: true, session }
                );

                if (!updated) {
                    throw new ApiError(
                        409,
                        "Hold could not be confirmed due to concurrent modification"
                    );
                }

                await appendAuditEvent(
                    {
                        eventType: AuditEventType.CONFIRM,
                        bookingId: updated._id.toString(),
                        actorId: actor.userId,
                        timestamp: serverNow,
                        payload: {
                            version: updated.version
                        }
                    },
                    session
                );

                confirmedObj = updated.toObject() as unknown as Record<string, unknown>;
            },
            {
                readConcern: { level: "snapshot" },
                writeConcern: { w: "majority" },
                readPreference: "primary"
            }
        );

        if (expiredHold) {
            notificationBus.emitRealtime("HOLD_EXPIRED", { bookingId: holdId });
            throw new ApiError(409, "Hold has expired and cannot be confirmed");
        }

        if (!confirmedObj) {
            throw new ApiError(500, "Hold confirmation failed");
        }

        notificationBus.emitRealtime("HOLD_CONFIRMED", {
            booking: confirmedObj
        });

        return confirmedObj;
    } finally {
        await session.endSession();
    }
};

export const createBooking = async (
    input: CreateBookingInput,
    actor: ActorContext,
    options: { dryRun: boolean; idempotency?: IdempotencyInput }
) => {
    if (
        input.priority === BookingPriority.EMERGENCY &&
        !hasEmergencyPower(actor)
    ) {
        throw new ApiError(
            403,
            "Only EMERGENCY_COORDINATOR can create EMERGENCY bookings"
        );
    }

    if (options.dryRun) {
        const serverNow = new Date();
        const specMap = await validateBookingResources(input);
        const activeDocs = await Booking.find({
            $or: [
                { status: BookingStatus.CONFIRMED },
                {
                    status: BookingStatus.HELD,
                    holdExpiresAt: { $gt: serverNow }
                }
            ]
        });

        const simulation = simulateCascade(
            {
                patientReference: input.patientReference,
                surgeryName: input.surgeryName,
                theatreId: input.theatreId,
                surgeonId: input.surgeonId,
                anaesthetistId: input.anaesthetistId,
                equipmentKitId: input.equipmentKitId,
                startMs: input.startTime.getTime(),
                endMs: input.endTime.getTime(),
                priority: input.priority
            },
            toScheduledBookings(activeDocs),
            specMap,
            { nowMs: serverNow.getTime() }
        );

        if (
            simulation.bumpedMoves.length > 0 &&
            !hasEmergencyPower(actor)
        ) {
            throw new ApiError(
                403,
                "Only EMERGENCY_COORDINATOR can bump existing bookings"
            );
        }

        return {
            responseStatus: simulation.allowed ? 200 : 409,
            responseBody: {
                success: simulation.allowed,
                dryRun: true,
                data: simulation
            },
            replayed: false
        };
    }

    if (!options.idempotency) {
        throw new ApiError(400, "A valid Idempotency-Key header is required");
    }

    const requestHash = generateRequestHash({ op: "BOOKING", ...input });
    const existingResponse = await getExistingIdempotencyResponse(
        options.idempotency.userId,
        options.idempotency.key,
        requestHash
    );
    if (existingResponse) {
        return existingResponse;
    }

    const session = await mongoose.startSession();

    try {
        let transactionResponse: {
            responseStatus: number;
            responseBody: Record<string, unknown>;
            replayed: boolean;
        } | null = null;
        let createdObj: Record<string, unknown> | null = null;
        let bumpedMoves: BumpedMove[] = [];

        await session.withTransaction(
            async () => {
                const [idempotencyRecord] = await Idempotency.create(
                    [
                        {
                            userId: new Types.ObjectId(options.idempotency!.userId),
                            key: options.idempotency!.key,
                            requestHash,
                            status: IdempotencyStatus.PROCESSING
                        }
                    ],
                    { session }
                );

                if (!idempotencyRecord) {
                    throw new ApiError(500, "Failed to create idempotency record");
                }

                await validateBookingResources(input, session);
                const allActiveResources = await toResourceSpecMap(session);

                // Lock all active resources in deterministic order so cascade
                // reschedules across any theatre/staff/kit are serialized cleanly.
                await acquireResourceLocks(
                    Array.from(allActiveResources.keys()),
                    session
                );

                const serverNow = new Date();
                await expireStaleHolds(serverNow, actor.userId, session);

                const activeDocs = await Booking.find({
                    $or: [
                        { status: BookingStatus.CONFIRMED },
                        {
                            status: BookingStatus.HELD,
                            holdExpiresAt: { $gt: serverNow }
                        }
                    ]
                }).session(session);

                const candidate: CandidateBooking = {
                    patientReference: input.patientReference,
                    surgeryName: input.surgeryName,
                    theatreId: input.theatreId,
                    surgeonId: input.surgeonId,
                    anaesthetistId: input.anaesthetistId,
                    equipmentKitId: input.equipmentKitId,
                    startMs: input.startTime.getTime(),
                    endMs: input.endTime.getTime(),
                    priority: input.priority
                };

                const simulation = simulateCascade(
                    candidate,
                    toScheduledBookings(activeDocs),
                    allActiveResources,
                    { nowMs: serverNow.getTime() }
                );

                if (!simulation.allowed) {
                    throw new ApiError(
                        409,
                        simulation.reason ?? "Resources are unavailable"
                    );
                }

                if (
                    simulation.bumpedMoves.length > 0 &&
                    !hasEmergencyPower(actor)
                ) {
                    throw new ApiError(
                        403,
                        "Only EMERGENCY_COORDINATOR can bump existing bookings"
                    );
                }

                const [booking] = await Booking.create(
                    [
                        {
                            patientReference: input.patientReference,
                            surgeryName: input.surgeryName,
                            theatreId: input.theatreId,
                            surgeonId: input.surgeonId,
                            anaesthetistId: input.anaesthetistId,
                            equipmentKitId: input.equipmentKitId,
                            startTime: input.startTime,
                            endTime: input.endTime,
                            priority: input.priority,
                            status: BookingStatus.CONFIRMED,
                            version: 0
                        }
                    ],
                    { session }
                );

                if (!booking) {
                    throw new ApiError(500, "Booking creation failed");
                }

                await appendAuditEvent(
                    {
                        eventType: AuditEventType.CREATE,
                        bookingId: booking._id.toString(),
                        actorId: actor.userId,
                        timestamp: serverNow,
                        payload: {
                            patientReference: booking.patientReference,
                            surgeryName: booking.surgeryName,
                            theatreId: booking.theatreId,
                            surgeonId: booking.surgeonId,
                            anaesthetistId: booking.anaesthetistId,
                            equipmentKitId: booking.equipmentKitId,
                            startTime: booking.startTime,
                            endTime: booking.endTime,
                            priority: booking.priority
                        }
                    },
                    session
                );

                await applyCascadeMoves(
                    simulation.bumpedMoves,
                    actor.userId,
                    serverNow,
                    session
                );

                createdObj = booking.toObject() as unknown as Record<string, unknown>;
                bumpedMoves = simulation.bumpedMoves;

                const responseBody = {
                    success: true,
                    message: "Booking confirmed",
                    data: {
                        booking: createdObj,
                        cascade: {
                            maxDepthReached: simulation.maxDepthReached,
                            totalDelayMinutes: simulation.totalDelayMinutes,
                            bumpedBookings: simulation.bumpedMoves
                        }
                    }
                };

                await Idempotency.updateOne(
                    {
                        _id: idempotencyRecord._id,
                        status: IdempotencyStatus.PROCESSING
                    },
                    {
                        $set: {
                            status: IdempotencyStatus.COMPLETED,
                            responseStatus: 201,
                            responseBody
                        }
                    },
                    { session }
                );

                transactionResponse = {
                    responseStatus: 201,
                    responseBody,
                    replayed: false
                };
            },
            {
                readConcern: { level: "snapshot" },
                writeConcern: { w: "majority" },
                readPreference: "primary"
            }
        );

        if (!transactionResponse) {
            throw new ApiError(500, "Booking transaction did not complete");
        }

        if (createdObj) {
            notificationBus.emitRealtime("BOOKING_CREATED", {
                booking: createdObj
            });
        }
        for (const move of bumpedMoves) {
            if (move.outcome === "NEEDS_MANUAL_ACTION") {
                notificationBus.emitRealtime("MANUAL_ACTION_REQUIRED", {
                    move
                });
            } else {
                notificationBus.emitRealtime("BOOKING_BUMPED", { move });
            }
        }

        return transactionResponse;
    } catch (error) {
        const isDuplicateKey =
            typeof error === "object" &&
            error !== null &&
            "code" in error &&
            (error as { code: number }).code === 11000;

        if (isDuplicateKey && options.idempotency) {
            const replay = await getExistingIdempotencyResponse(
                options.idempotency.userId,
                options.idempotency.key,
                requestHash
            );
            if (replay) {
                return replay;
            }
        }

        throw error;
    } finally {
        await session.endSession();
    }
};

export const rescheduleBooking = async (
    bookingId: string,
    input: {
        patientReference?: string;
        surgeryName?: string;
        theatreId?: string;
        surgeonId?: string;
        anaesthetistId?: string;
        equipmentKitId?: string;
        priority?: BookingPriority;
        startTime: Date;
        endTime: Date;
        version: number;
    },
    actor: ActorContext,
    dryRun: boolean
) => {
    const existing = await Booking.findById(bookingId);
    if (!existing) {
        throw new ApiError(404, "Booking not found");
    }

    if (
        existing.status !== BookingStatus.CONFIRMED &&
        existing.status !== BookingStatus.NEEDS_MANUAL_ACTION
    ) {
        throw new ApiError(
            409,
            `Cannot reschedule booking with status ${existing.status}`
        );
    }

    if (existing.version !== input.version) {
        throw new ApiError(
            409,
            "Optimistic concurrency conflict: booking was modified by another user"
        );
    }

    const nextPriority = input.priority ?? existing.priority;
    if (
        nextPriority === BookingPriority.EMERGENCY &&
        !hasEmergencyPower(actor)
    ) {
        throw new ApiError(
            403,
            "Only EMERGENCY_COORDINATOR can assign EMERGENCY priority"
        );
    }

    const nextResources: BookingResourceInput = {
        theatreId: input.theatreId ?? existing.theatreId.toString(),
        surgeonId: input.surgeonId ?? existing.surgeonId.toString(),
        anaesthetistId:
            input.anaesthetistId ?? existing.anaesthetistId.toString(),
        equipmentKitId:
            input.equipmentKitId ?? existing.equipmentKitId.toString()
    };

    if (dryRun) {
        const serverNow = new Date();
        await validateBookingResources(nextResources);
        const specMap = await toResourceSpecMap();
        const activeDocs = await Booking.find({
            $or: [
                { status: BookingStatus.CONFIRMED },
                {
                    status: BookingStatus.HELD,
                    holdExpiresAt: { $gt: serverNow }
                }
            ]
        });

        const simulation = simulateCascade(
            {
                id: existing._id.toString(),
                patientReference:
                    input.patientReference ?? existing.patientReference,
                surgeryName: input.surgeryName ?? existing.surgeryName,
                ...nextResources,
                startMs: input.startTime.getTime(),
                endMs: input.endTime.getTime(),
                priority: nextPriority
            },
            toScheduledBookings(activeDocs),
            specMap,
            { nowMs: serverNow.getTime() }
        );

        return {
            status: simulation.allowed ? 200 : 409,
            body: {
                success: simulation.allowed,
                dryRun: true,
                data: simulation
            }
        };
    }

    const session = await mongoose.startSession();
    try {
        let updatedObj: Record<string, unknown> | null = null;
        let bumpedMoves: BumpedMove[] = [];

        await session.withTransaction(
            async () => {
                const target = await Booking.findById(bookingId).session(session);
                if (!target) {
                    throw new ApiError(404, "Booking not found");
                }
                if (target.version !== input.version) {
                    throw new ApiError(
                        409,
                        "Optimistic concurrency conflict: booking was modified"
                    );
                }

                await validateBookingResources(nextResources, session);
                const allActiveResources = await toResourceSpecMap(session);
                await acquireResourceLocks(
                    Array.from(allActiveResources.keys()),
                    session
                );

                const serverNow = new Date();
                await expireStaleHolds(serverNow, actor.userId, session);

                const activeDocs = await Booking.find({
                    $or: [
                        { status: BookingStatus.CONFIRMED },
                        {
                            status: BookingStatus.HELD,
                            holdExpiresAt: { $gt: serverNow }
                        }
                    ]
                }).session(session);

                const simulation = simulateCascade(
                    {
                        id: target._id.toString(),
                        patientReference:
                            input.patientReference ?? target.patientReference,
                        surgeryName: input.surgeryName ?? target.surgeryName,
                        ...nextResources,
                        startMs: input.startTime.getTime(),
                        endMs: input.endTime.getTime(),
                        priority: nextPriority
                    },
                    toScheduledBookings(activeDocs),
                    allActiveResources,
                    { nowMs: serverNow.getTime() }
                );

                if (!simulation.allowed) {
                    throw new ApiError(
                        409,
                        simulation.reason ?? "Target slot is unavailable"
                    );
                }

                if (
                    simulation.bumpedMoves.length > 0 &&
                    !hasEmergencyPower(actor)
                ) {
                    throw new ApiError(
                        403,
                        "Only EMERGENCY_COORDINATOR can bump existing bookings"
                    );
                }

                const updated = await Booking.findOneAndUpdate(
                    { _id: target._id, version: input.version },
                    {
                        $set: {
                            patientReference:
                                input.patientReference ??
                                target.patientReference,
                            surgeryName:
                                input.surgeryName ?? target.surgeryName,
                            theatreId: new Types.ObjectId(
                                nextResources.theatreId
                            ),
                            surgeonId: new Types.ObjectId(
                                nextResources.surgeonId
                            ),
                            anaesthetistId: new Types.ObjectId(
                                nextResources.anaesthetistId
                            ),
                            equipmentKitId: new Types.ObjectId(
                                nextResources.equipmentKitId
                            ),
                            priority: nextPriority,
                            startTime: input.startTime,
                            endTime: input.endTime,
                            status: BookingStatus.CONFIRMED
                        },
                        $inc: { version: 1 }
                    },
                    { new: true, session }
                );

                if (!updated) {
                    throw new ApiError(
                        409,
                        "Optimistic concurrency conflict during update"
                    );
                }

                await appendAuditEvent(
                    {
                        eventType: AuditEventType.RESCHEDULE,
                        bookingId: updated._id.toString(),
                        actorId: actor.userId,
                        timestamp: serverNow,
                        payload: {
                            previousStartTime: target.startTime,
                            previousEndTime: target.endTime,
                            startTime: updated.startTime,
                            endTime: updated.endTime,
                            version: updated.version
                        }
                    },
                    session
                );

                await applyCascadeMoves(
                    simulation.bumpedMoves,
                    actor.userId,
                    serverNow,
                    session
                );

                updatedObj = updated.toObject() as unknown as Record<string, unknown>;
                bumpedMoves = simulation.bumpedMoves;
            },
            {
                readConcern: { level: "snapshot" },
                writeConcern: { w: "majority" },
                readPreference: "primary"
            }
        );

        if (updatedObj) {
            notificationBus.emitRealtime("BOOKING_RESCHEDULED", {
                booking: updatedObj
            });
        }
        for (const move of bumpedMoves) {
            if (move.outcome === "NEEDS_MANUAL_ACTION") {
                notificationBus.emitRealtime("MANUAL_ACTION_REQUIRED", {
                    move
                });
            } else {
                notificationBus.emitRealtime("BOOKING_BUMPED", { move });
            }
        }

        return {
            status: 200,
            body: {
                success: true,
                data: {
                    booking: updatedObj,
                    bumpedBookings: bumpedMoves
                }
            }
        };
    } finally {
        await session.endSession();
    }
};

export const cancelBooking = async (
    bookingId: string,
    version: number,
    actor: ActorContext
) => {
    const session = await mongoose.startSession();
    try {
        let cancelledObj: Record<string, unknown> | null = null;

        await session.withTransaction(
            async () => {
                const target = await Booking.findById(bookingId).session(session);
                if (!target) {
                    throw new ApiError(404, "Booking not found");
                }
                if (target.version !== version) {
                    throw new ApiError(
                        409,
                        "Optimistic concurrency conflict: booking was modified"
                    );
                }

                const serverNow = new Date();
                const updated = await Booking.findOneAndUpdate(
                    { _id: target._id, version },
                    {
                        $set: { status: BookingStatus.CANCELLED },
                        $inc: { version: 1 }
                    },
                    { new: true, session }
                );

                if (!updated) {
                    throw new ApiError(
                        409,
                        "Optimistic concurrency conflict during cancel"
                    );
                }

                await appendAuditEvent(
                    {
                        eventType: AuditEventType.CANCEL,
                        bookingId: updated._id.toString(),
                        actorId: actor.userId,
                        timestamp: serverNow,
                        payload: {
                            previousStatus: target.status,
                            version: updated.version
                        }
                    },
                    session
                );

                cancelledObj = updated.toObject() as unknown as Record<string, unknown>;
            },
            {
                readConcern: { level: "snapshot" },
                writeConcern: { w: "majority" },
                readPreference: "primary"
            }
        );

        if (cancelledObj) {
            notificationBus.emitRealtime("BOOKING_CANCELLED", {
                booking: cancelledObj
            });
        }

        return cancelledObj;
    } finally {
        await session.endSession();
    }
};

export const listBookings = async (filters: {
    from?: Date;
    to?: Date;
    status?: BookingStatus;
}) => {
    const serverNow = new Date();

    // Lazily expire stale holds on read without depending on a cron job.
    const staleCount = await Booking.countDocuments({
        status: BookingStatus.HELD,
        holdExpiresAt: { $lte: serverNow }
    });

    if (staleCount > 0) {
        const session = await mongoose.startSession();
        try {
            await session.withTransaction(async () => {
                await expireStaleHolds(serverNow, "SYSTEM_LAZY_EXPIRY", session);
            });
        } finally {
            await session.endSession();
        }
    }

    const query: Record<string, unknown> = {};
    if (filters.status) {
        query.status = filters.status;
    }
    if (filters.from || filters.to) {
        query.$and = [
            ...(filters.to ? [{ startTime: { $lt: filters.to } }] : []),
            ...(filters.from ? [{ endTime: { $gt: filters.from } }] : [])
        ];
    }

    return Booking.find(query).sort({ startTime: 1 }).lean();
};
