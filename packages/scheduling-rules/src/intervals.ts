const MS_PER_MINUTE = 60_000;

/**
 * Returns the end timestamp (in epoch ms) including the resource's turnover buffer.
 * Intervals are treated as half-open: [startMs, effectiveEndMs).
 */
export const getEffectiveEndMs = (
    endMs: number,
    turnoverBufferMinutes: number
): number => {
    const safeBuffer = Math.max(0, turnoverBufferMinutes);
    return endMs + safeBuffer * MS_PER_MINUTE;
};

/**
 * Half-open interval overlap check: [aStart, aEnd) vs [bStart, bEnd).
 * Touching boundaries (aEnd === bStart or bEnd === aStart) do NOT overlap.
 */
export const intervalsOverlap = (
    aStartMs: number,
    aEndMs: number,
    bStartMs: number,
    bEndMs: number
): boolean => {
    return aStartMs < bEndMs && bStartMs < aEndMs;
};

/**
 * Checks whether two bookings conflict on a shared resource that has a given
 * turnover buffer. Both bookings occupy [start, end + buffer) on that resource.
 */
export const hasBufferedConflict = (
    candidateStartMs: number,
    candidateEndMs: number,
    existingStartMs: number,
    existingEndMs: number,
    turnoverBufferMinutes: number
): boolean => {
    const candidateEffectiveEnd = getEffectiveEndMs(
        candidateEndMs,
        turnoverBufferMinutes
    );
    const existingEffectiveEnd = getEffectiveEndMs(
        existingEndMs,
        turnoverBufferMinutes
    );

    return intervalsOverlap(
        candidateStartMs,
        candidateEffectiveEnd,
        existingStartMs,
        existingEffectiveEnd
    );
};
