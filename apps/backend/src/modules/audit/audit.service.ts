import { ClientSession } from "mongoose";

import AuditCounter from "./models/AuditCounter.model";
import AuditEvent, { IAuditEvent } from "./models/AuditEvent.model";
import { AppendAuditInput, AuditVerifyResult } from "./audit.types";
import { computeAuditHash } from "../../utils/canonical.util";

export const GENESIS_HASH = "0".repeat(64);
const COUNTER_ID = "audit_ledger";

const buildCanonicalEventPayload = (
    sequence: number,
    input: {
        eventType: string;
        bookingId: string;
        actorId: string;
        timestamp: Date;
        payload: Record<string, unknown>;
    }
) => ({
    sequence,
    eventType: input.eventType,
    bookingId: input.bookingId,
    actorId: input.actorId,
    timestamp: input.timestamp,
    payload: input.payload
});

/**
 * Appends a hash-chained audit event inside the caller's MongoDB transaction.
 * Concurrency safety: `AuditCounter` acquire-updates a single counter document
 * inside the transaction, serializing concurrent writers so `seq = N` always
 * observes committed `seq = N - 1`, preventing gaps and forked chains.
 */
export const appendAuditEvent = async (
    input: AppendAuditInput,
    session: ClientSession
): Promise<IAuditEvent> => {
    const counter = await AuditCounter.findOneAndUpdate(
        { _id: COUNTER_ID },
        { $inc: { seq: 1 } },
        { upsert: true, new: true, session }
    );

    if (!counter) {
        throw new Error("Failed to increment audit sequence counter");
    }

    const sequence = counter.seq;
    let prevHash = GENESIS_HASH;

    if (sequence > 1) {
        const previousEvent = await AuditEvent.findOne({
            sequence: sequence - 1
        }).session(session);

        if (!previousEvent) {
            throw new Error(
                `Audit chain integrity error: missing sequence ${sequence - 1}`
            );
        }

        prevHash = previousEvent.hash;
    }

    const canonicalPayload = buildCanonicalEventPayload(sequence, input);
    const hash = computeAuditHash(prevHash, canonicalPayload);

    const [created] = await AuditEvent.create(
        [
            {
                sequence,
                eventType: input.eventType,
                bookingId: input.bookingId,
                actorId: input.actorId,
                timestamp: input.timestamp,
                payload: input.payload,
                prevHash,
                hash
            }
        ],
        { session }
    );

    if (!created) {
        throw new Error("Failed to create audit event");
    }

    return created;
};

/**
 * Walks the audit chain in ascending sequence order (optionally bounded by
 * `fromSeq` and `toSeq`) and verifies sequence continuity, `prevHash` linkage,
 * and SHA-256 content hashes.
 */
export const verifyAuditChain = async (
    fromSeq?: number,
    toSeq?: number
): Promise<AuditVerifyResult> => {
    const startSeq = fromSeq ?? 1;

    const filter: Record<string, unknown> = {
        sequence: {
            $gte: startSeq,
            ...(toSeq !== undefined ? { $lte: toSeq } : {})
        }
    };

    const events = await AuditEvent.find(filter)
        .sort({ sequence: 1 })
        .lean();

    if (events.length === 0) {
        return {
            valid: true,
            checkedCount: 0,
            fromSequence: null,
            toSequence: null
        };
    }

    let expectedPrevHash = GENESIS_HASH;
    if (startSeq > 1) {
        const anchor = await AuditEvent.findOne({
            sequence: startSeq - 1
        }).lean();

        if (!anchor) {
            return {
                valid: false,
                checkedCount: 0,
                fromSequence: startSeq,
                toSequence: toSeq ?? null,
                firstInvalidSequence: startSeq - 1,
                reason: `Missing preceding anchor event at sequence ${startSeq - 1}`
            };
        }

        expectedPrevHash = anchor.hash;
    }

    let expectedSeq = startSeq;
    let checkedCount = 0;

    for (const event of events) {
        if (event.sequence !== expectedSeq) {
            return {
                valid: false,
                checkedCount,
                fromSequence: startSeq,
                toSequence: toSeq ?? events[events.length - 1]?.sequence ?? null,
                firstInvalidSequence: expectedSeq,
                reason: `Missing audit event at sequence ${expectedSeq} (found ${event.sequence})`
            };
        }

        if (event.prevHash !== expectedPrevHash) {
            return {
                valid: false,
                checkedCount,
                fromSequence: startSeq,
                toSequence: toSeq ?? events[events.length - 1]?.sequence ?? null,
                firstInvalidSequence: event.sequence,
                reason: "prevHash mismatch (broken chain link)"
            };
        }

        const expectedHash = computeAuditHash(
            event.prevHash,
            buildCanonicalEventPayload(event.sequence, {
                eventType: event.eventType,
                bookingId: event.bookingId,
                actorId: event.actorId,
                timestamp: new Date(event.timestamp),
                payload: event.payload
            })
        );

        if (event.hash !== expectedHash) {
            return {
                valid: false,
                checkedCount,
                fromSequence: startSeq,
                toSequence: toSeq ?? events[events.length - 1]?.sequence ?? null,
                firstInvalidSequence: event.sequence,
                reason: "Hash mismatch (event payload or metadata tampered)"
            };
        }

        expectedPrevHash = event.hash;
        expectedSeq += 1;
        checkedCount += 1;
    }

    return {
        valid: true,
        checkedCount,
        fromSequence: startSeq,
        toSequence: events[events.length - 1]?.sequence ?? startSeq
    };
};

export const listAuditEvents = async (limit = 100, bookingId?: string) => {
    const query = bookingId ? { bookingId } : {};
    return AuditEvent.find(query)
        .sort({ sequence: -1 })
        .limit(limit)
        .lean();
};
