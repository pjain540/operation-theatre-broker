import crypto from "crypto";
import { Types } from "mongoose";

const normalizeValue = (value: unknown): unknown => {
    if (value instanceof Date) {
        return value.toISOString();
    }

    if (value instanceof Types.ObjectId) {
        return value.toString();
    }

    if (typeof value === "number") {
        if (!Number.isFinite(value)) {
            throw new Error("Non-finite numbers are not allowed in canonical serialization");
        }
        return Object.is(value, -0) ? 0 : value;
    }

    if (Array.isArray(value)) {
        return value.map(normalizeValue);
    }

    if (value !== null && typeof value === "object") {
        const normalizedObject: Record<string, unknown> = {};
        const sortedKeys = Object.keys(value).sort();

        for (const key of sortedKeys) {
            const item = (value as Record<string, unknown>)[key];

            if (item === undefined) {
                continue;
            }

            normalizedObject[key] = normalizeValue(item);
        }

        return normalizedObject;
    }

    return value;
};

/**
 * Canonical JSON serialization:
 * - Keys sorted lexicographically at every object nesting level
 * - `undefined` object properties omitted
 * - `Date` serialized as UTC ISO-8601 strings
 * - `ObjectId` serialized as 24-char hex strings
 * - `-0` normalized to `0`; `NaN` / `Infinity` rejected
 * - Compact JSON (no extra whitespace), UTF-8 encoded
 */
export const canonicalStringify = (data: unknown): string => {
    return JSON.stringify(normalizeValue(data));
};

export const generateRequestHash = (data: unknown): string => {
    const canonicalData = canonicalStringify(data);

    return crypto
        .createHash("sha256")
        .update(canonicalData, "utf8")
        .digest("hex");
};

export const computeAuditHash = (
    prevHash: string,
    canonicalPayload: unknown
): string => {
    const serialized = canonicalStringify(canonicalPayload);

    return crypto
        .createHash("sha256")
        .update(prevHash + serialized, "utf8")
        .digest("hex");
};
