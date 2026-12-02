import { z } from "zod";

export const verifyAuditSchema = z.object({
    body: z.object({}).optional(),
    params: z.object({}),
    query: z.object({
        from: z.coerce.number().int().min(1).optional(),
        to: z.coerce.number().int().min(1).optional()
    }).refine(
        (q) => q.from === undefined || q.to === undefined || q.to >= q.from,
        {
            message: "`to` sequence must be greater than or equal to `from`",
            path: ["to"]
        }
    )
});
