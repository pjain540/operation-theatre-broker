import crypto from "crypto";

export const generateRequestHash = (data: unknown): string => {
    const canonicalData = JSON.stringify(data);

    return crypto
        .createHash("sha256")
        .update(canonicalData)
        .digest("hex");
};