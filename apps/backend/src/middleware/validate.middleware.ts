
import { RequestHandler } from "express";
import { z } from "zod";
import { ApiError } from "../utils/ApiError";

const validate = (schema: z.ZodType): RequestHandler => {
    return (req, _res, next) => {
        const result = schema.safeParse({
            body: req.body ?? {},
            params: req.params ?? {},
            query: req.query ?? {}
        });

        if (!result.success) {
            const errors = result.error.issues.map((issue) => ({
                field: issue.path.join("."),
                message: issue.message
            }));

            return next(
                new ApiError(400, JSON.stringify(errors))
            );
        }

        if (result.data && typeof result.data === "object") {
            if ("body" in result.data) {
                req.body = result.data.body;
            }
            if ("query" in result.data && result.data.query && typeof result.data.query === "object") {
                Object.assign(req.query, result.data.query);
            }
        }
        next();
    };
};

export default validate;
