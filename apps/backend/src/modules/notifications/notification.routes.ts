import { Router, Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { ApiError } from "../../utils/ApiError";
import { JwtPayload } from "../auth/auth.types";
import User from "../users/models/User.model";
import { registerSseClient } from "./notification.service";

const router = Router();

/**
 * @swagger
 * /api/v1/events/stream:
 *   get:
 *     summary: Subscribe to real-time schedule updates over Server-Sent Events (SSE)
 *     tags: [Events]
 *     parameters:
 *       - in: query
 *         name: token
 *         schema: { type: string }
 *         description: JWT token (or pass Authorization Bearer header)
 *     responses:
 *       200: { description: SSE event stream }
 *       401: { description: Authentication required }
 */
router.get(
    "/stream",
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
        try {
            const authHeader = req.headers.authorization;
            const queryToken =
                typeof req.query.token === "string" ? req.query.token : undefined;

            const token =
                authHeader && authHeader.startsWith("Bearer ")
                    ? authHeader.split(" ")[1]
                    : queryToken;

            if (!token) {
                throw new ApiError(401, "Authentication token is required");
            }

            const jwtSecret = process.env.JWT_SECRET;
            if (!jwtSecret) {
                throw new Error("JWT_SECRET is not configured");
            }

            const decoded = jwt.verify(token, jwtSecret, {
                issuer: "operating-theatre-broker"
            }) as JwtPayload;

            const user = await User.findById(decoded.userId);
            if (!user || !user.isActive) {
                throw new ApiError(401, "User is invalid or inactive");
            }

            const cleanup = registerSseClient(res);
            req.on("close", () => {
                cleanup();
            });
        } catch (error) {
            if (
                error instanceof jwt.JsonWebTokenError ||
                error instanceof jwt.TokenExpiredError
            ) {
                next(new ApiError(401, "Invalid or expired token"));
                return;
            }
            next(error);
        }
    }
);

export default router;
