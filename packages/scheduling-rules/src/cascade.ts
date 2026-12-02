import { hasBufferedConflict } from "./intervals";
import { getUniqueAssignedResources } from "./resources";
import {
    BumpedMove,
    CandidateBooking,
    CascadeOptions,
    CascadeSimulationResult,
    ConflictDetail,
    Priority,
    ResourceSpec,
    ScheduledBooking
} from "./types";

const MS_PER_MINUTE = 60_000;
const MS_PER_HOUR = 60 * MS_PER_MINUTE;

export const DEFAULT_MAX_CASCADE_DEPTH = 4;
export const DEFAULT_RESCHEDULE_WINDOW_HOURS = 48;
export const DEFAULT_SLOT_STEP_MINUTES = 15;

export const PRIORITY_RANK: Record<Priority, number> = {
    ELECTIVE: 1,
    URGENT: 2,
    EMERGENCY: 3
};

/**
 * Direct preemption check for a newly submitted booking:
 * EMERGENCY > URGENT > ELECTIVE. Equal priority never bumps.
 */
export const canPreempt = (
    incomingPriority: Priority,
    existingPriority: Priority
): boolean => {
    return PRIORITY_RANK[incomingPriority] > PRIORITY_RANK[existingPriority];
};

/**
 * Cascade preemption check when a bumped booking is being rescheduled:
 * Only downward in priority, OR within the same tier when the bumped item
 * is lower-priority than the one that displaced it.
 */
export const canCascadePreempt = (
    moverPriority: Priority,
    targetPriority: Priority,
    displacedByHigherPriority: boolean
): boolean => {
    const moverRank = PRIORITY_RANK[moverPriority];
    const targetRank = PRIORITY_RANK[targetPriority];

    if (moverRank > targetRank) {
        return true;
    }

    if (moverRank === targetRank && displacedByHigherPriority) {
        return true;
    }

    return false;
};

/**
 * Returns true if the booking currently occupies its resources at `nowMs`.
 * Expired holds are treated as free at read time without depending on a cron job.
 */
export const isBookingOccupying = (
    booking: ScheduledBooking,
    nowMs: number
): boolean => {
    if (booking.status === "CONFIRMED") {
        return true;
    }

    if (booking.status === "HELD") {
        return (
            booking.holdExpiresAtMs !== undefined &&
            booking.holdExpiresAtMs > nowMs
        );
    }

    return false;
};

/**
 * Finds all active bookings that conflict with `candidate` across its
 * deduplicated resources, accounting for each resource's turnover buffer.
 */
export const findBookingConflicts = (
    candidate: CandidateBooking,
    bookings: readonly ScheduledBooking[],
    resourceMap: ReadonlyMap<string, ResourceSpec>,
    nowMs: number
): ConflictDetail[] => {
    const assignedResources = getUniqueAssignedResources(candidate, resourceMap);
    const conflicts: ConflictDetail[] = [];
    const seenBookingIds = new Set<string>();

    for (const booking of bookings) {
        if (candidate.id && booking.id === candidate.id) {
            continue;
        }

        if (!isBookingOccupying(booking, nowMs)) {
            continue;
        }

        for (const resource of assignedResources) {
            const usesResource =
                booking.theatreId === resource.id ||
                booking.surgeonId === resource.id ||
                booking.anaesthetistId === resource.id ||
                booking.equipmentKitId === resource.id;

            if (!usesResource) {
                continue;
            }

            const overlaps = hasBufferedConflict(
                candidate.startMs,
                candidate.endMs,
                booking.startMs,
                booking.endMs,
                resource.turnoverBufferMinutes
            );

            if (overlaps && !seenBookingIds.has(booking.id)) {
                seenBookingIds.add(booking.id);
                conflicts.push({
                    bookingId: booking.id,
                    resourceId: resource.id,
                    resourceName: resource.name,
                    priority: booking.priority,
                    status: booking.status
                });
            }
        }
    }

    return conflicts;
};

interface InternalPlacementResult {
    success: boolean;
    hitMaxDepth: boolean;
    reason?: string;
    maxDepthReached: number;
    moves: BumpedMove[];
    workingSchedule: ScheduledBooking[];
}

const placeDisplacedBooking = (
    displaced: ScheduledBooking,
    rootDisplacerPriority: Priority,
    depth: number,
    workingSchedule: ScheduledBooking[],
    resourceMap: ReadonlyMap<string, ResourceSpec>,
    nowMs: number,
    maxDepth: number,
    windowMs: number,
    stepMs: number
): InternalPlacementResult => {
    const durationMs = displaced.endMs - displaced.startMs;
    const searchStartMs = Math.max(nowMs, displaced.startMs) + stepMs;
    const searchEndMs = displaced.startMs + windowMs;
    const displacedByHigher =
        PRIORITY_RANK[rootDisplacerPriority] > PRIORITY_RANK[displaced.priority];

    let hitMaxDepth = false;

    for (
        let slotStart = searchStartMs;
        slotStart <= searchEndMs;
        slotStart += stepMs
    ) {
        const slotEnd = slotStart + durationMs;
        const candidate: CandidateBooking = {
            id: displaced.id,
            patientReference: displaced.patientReference,
            surgeryName: displaced.surgeryName,
            theatreId: displaced.theatreId,
            surgeonId: displaced.surgeonId,
            anaesthetistId: displaced.anaesthetistId,
            equipmentKitId: displaced.equipmentKitId,
            startMs: slotStart,
            endMs: slotEnd,
            priority: displaced.priority
        };

        const conflicts = findBookingConflicts(
            candidate,
            workingSchedule,
            resourceMap,
            nowMs
        );

        // Free slot found with zero further bumps.
        if (conflicts.length === 0) {
            const updatedSchedule: ScheduledBooking[] = [
                ...workingSchedule,
                {
                    ...displaced,
                    startMs: slotStart,
                    endMs: slotEnd,
                    status: "CONFIRMED"
                }
            ];

            const delayMinutes = Math.round(
                (slotStart - displaced.startMs) / MS_PER_MINUTE
            );

            return {
                success: true,
                hitMaxDepth: false,
                maxDepthReached: depth,
                moves: [
                    {
                        bookingId: displaced.id,
                        patientReference: displaced.patientReference,
                        surgeryName: displaced.surgeryName,
                        priority: displaced.priority,
                        depth,
                        originalStartMs: displaced.startMs,
                        originalEndMs: displaced.endMs,
                        newStartMs: slotStart,
                        newEndMs: slotEnd,
                        delayMinutes,
                        outcome: "RESCHEDULED"
                    }
                ],
                workingSchedule: updatedSchedule
            };
        }

        // Check if all conflicts at this slot can be preempted downward.
        const allPreemptable = conflicts.every((c) =>
            canCascadePreempt(displaced.priority, c.priority, displacedByHigher)
        );

        if (!allPreemptable) {
            continue;
        }

        if (depth >= maxDepth) {
            hitMaxDepth = true;
            continue;
        }

        // Tentatively remove the newly displaced bookings and place `displaced` here.
        const conflictIds = new Set(conflicts.map((c) => c.bookingId));
        const nextDisplacedList = workingSchedule
            .filter((b) => conflictIds.has(b.id))
            .sort((a, b) => a.startMs - b.startMs);

        let nextSchedule: ScheduledBooking[] = [
            ...workingSchedule.filter((b) => !conflictIds.has(b.id)),
            {
                ...displaced,
                startMs: slotStart,
                endMs: slotEnd,
                status: "CONFIRMED"
            }
        ];

        const delayMinutes = Math.round(
            (slotStart - displaced.startMs) / MS_PER_MINUTE
        );

        const branchMoves: BumpedMove[] = [
            {
                bookingId: displaced.id,
                patientReference: displaced.patientReference,
                surgeryName: displaced.surgeryName,
                priority: displaced.priority,
                depth,
                originalStartMs: displaced.startMs,
                originalEndMs: displaced.endMs,
                newStartMs: slotStart,
                newEndMs: slotEnd,
                delayMinutes,
                outcome: "RESCHEDULED"
            }
        ];

        let branchMaxDepth = depth;
        let branchFailed = false;
        let branchHitMaxDepth = false;

        for (const nextDisplaced of nextDisplacedList) {
            const subResult = placeDisplacedBooking(
                nextDisplaced,
                rootDisplacerPriority,
                depth + 1,
                nextSchedule,
                resourceMap,
                nowMs,
                maxDepth,
                windowMs,
                stepMs
            );

            if (!subResult.success) {
                branchFailed = true;
                branchHitMaxDepth = subResult.hitMaxDepth;
                break;
            }

            nextSchedule = subResult.workingSchedule;
            branchMoves.push(...subResult.moves);
            branchMaxDepth = Math.max(branchMaxDepth, subResult.maxDepthReached);
        }

        if (!branchFailed) {
            return {
                success: true,
                hitMaxDepth: false,
                maxDepthReached: branchMaxDepth,
                moves: branchMoves,
                workingSchedule: nextSchedule
            };
        }

        if (branchHitMaxDepth) {
            hitMaxDepth = true;
        }
    }

    if (hitMaxDepth) {
        return {
            success: false,
            hitMaxDepth: true,
            reason: `Cascade depth exceeds maximum limit of ${maxDepth} levels`,
            maxDepthReached: maxDepth + 1,
            moves: [],
            workingSchedule
        };
    }

    // No valid slot within 48 hours due to non-preemptable bookings -> NEEDS_MANUAL_ACTION.
    return {
        success: true,
        hitMaxDepth: false,
        maxDepthReached: depth,
        moves: [
            {
                bookingId: displaced.id,
                patientReference: displaced.patientReference,
                surgeryName: displaced.surgeryName,
                priority: displaced.priority,
                depth,
                originalStartMs: displaced.startMs,
                originalEndMs: displaced.endMs,
                newStartMs: null,
                newEndMs: null,
                delayMinutes: null,
                outcome: "NEEDS_MANUAL_ACTION"
            }
        ],
        workingSchedule
    };
};

/**
 * Simulates placing `candidate` into `existingBookings`, computing any priority
 * preemption cascade, new slots, per-booking delays, and depth-limit violations.
 * Pure function with no side effects — safe for both server execution and UI dry-runs.
 */
export const simulateCascade = (
    candidate: CandidateBooking,
    existingBookings: readonly ScheduledBooking[],
    resourceMap: ReadonlyMap<string, ResourceSpec>,
    options: CascadeOptions
): CascadeSimulationResult => {
    const maxDepth = options.maxDepth ?? DEFAULT_MAX_CASCADE_DEPTH;
    const windowHours =
        options.rescheduleWindowHours ?? DEFAULT_RESCHEDULE_WINDOW_HOURS;
    const stepMinutes = options.slotStepMinutes ?? DEFAULT_SLOT_STEP_MINUTES;
    const windowMs = windowHours * MS_PER_HOUR;
    const stepMs = stepMinutes * MS_PER_MINUTE;

    const activeSchedule = existingBookings.filter(
        (b) =>
            (!candidate.id || b.id !== candidate.id) &&
            isBookingOccupying(b, options.nowMs)
    );

    const initialConflicts = findBookingConflicts(
        candidate,
        activeSchedule,
        resourceMap,
        options.nowMs
    );

    if (initialConflicts.length === 0) {
        return {
            allowed: true,
            maxDepthReached: 0,
            bumpedMoves: [],
            blockingConflicts: [],
            totalDelayMinutes: 0
        };
    }

    const blockingConflicts = initialConflicts.filter(
        (c) => !canPreempt(candidate.priority, c.priority)
    );

    if (blockingConflicts.length > 0) {
        return {
            allowed: false,
            reason: `Cannot preempt ${blockingConflicts
                .map((c) => `${c.resourceName} (${c.priority})`)
                .join(", ")}`,
            maxDepthReached: 0,
            bumpedMoves: [],
            blockingConflicts,
            totalDelayMinutes: 0
        };
    }

    const displacedIds = new Set(initialConflicts.map((c) => c.bookingId));
    const displacedBookings = activeSchedule
        .filter((b) => displacedIds.has(b.id))
        .sort((a, b) => a.startMs - b.startMs);

    let workingSchedule: ScheduledBooking[] = [
        ...activeSchedule.filter((b) => !displacedIds.has(b.id)),
        {
            id: candidate.id ?? "__candidate__",
            patientReference: candidate.patientReference,
            surgeryName: candidate.surgeryName,
            theatreId: candidate.theatreId,
            surgeonId: candidate.surgeonId,
            anaesthetistId: candidate.anaesthetistId,
            equipmentKitId: candidate.equipmentKitId,
            startMs: candidate.startMs,
            endMs: candidate.endMs,
            priority: candidate.priority,
            status: "CONFIRMED"
        }
    ];

    const allMoves: BumpedMove[] = [];
    let maxDepthReached = 1;

    for (const displaced of displacedBookings) {
        const result = placeDisplacedBooking(
            displaced,
            candidate.priority,
            1,
            workingSchedule,
            resourceMap,
            options.nowMs,
            maxDepth,
            windowMs,
            stepMs
        );

        if (!result.success) {
            return {
                allowed: false,
                reason: result.reason ?? "Cascade simulation failed",
                maxDepthReached: result.maxDepthReached,
                bumpedMoves: [],
                blockingConflicts: initialConflicts,
                totalDelayMinutes: 0
            };
        }

        workingSchedule = result.workingSchedule;
        allMoves.push(...result.moves);
        maxDepthReached = Math.max(maxDepthReached, result.maxDepthReached);
    }

    const totalDelayMinutes = allMoves.reduce(
        (sum, move) => sum + (move.delayMinutes ?? 0),
        0
    );

    return {
        allowed: true,
        maxDepthReached,
        bumpedMoves: allMoves,
        blockingConflicts: [],
        totalDelayMinutes
    };
};
