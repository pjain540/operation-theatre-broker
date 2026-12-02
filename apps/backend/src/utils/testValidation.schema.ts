
import { z } from "zod";

export const testValidationSchema = z.object({
    body: z.object({
        name: z.string().min(3, "Name must contain at least 3 characters"),
        age: z.number().min(18, "Age must be at least 18")
    }),
    params: z.object({}),
    query: z.object({})
});
