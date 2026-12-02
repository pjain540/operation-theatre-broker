
import { z } from "zod";

export const idempotencyKeySchema = z
    .string()
    .trim()
    .min(8, "Idempotency-Key must contain at least 8 characters")
    .max(255, "Idempotency-Key cannot exceed 255 characters")
    .regex(
        /^[a-zA-Z0-9._:-]+$/,
        "Idempotency-Key contains unsupported characters"
    );
