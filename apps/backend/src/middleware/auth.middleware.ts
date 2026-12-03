
import { RequestHandler } from "express";
import jwt from "jsonwebtoken";

import { ApiError } from "../utils/ApiError";
import { JwtPayload } from "../modules/auth/auth.types";
import User from "../modules/users/models/User.model";
import { getEffectivePermissions } from "../modules/permissions/permission.service";
import logger from "../utils/logger";

const authenticate: RequestHandler = async (
    req,
    _res,
    next
) => {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith("Bearer ")) {
            throw new ApiError(401, "Authentication token is required");
        }

        const token = authHeader.split(" ")[1];

        if (!token) {
            throw new ApiError(401, "Invalid authorization header");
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

        const permissions = await getEffectivePermissions(
            user.roles,
            user.isAdmin
        );

        req.user = {
            userId: user._id.toString(),
            roles: user.roles,
            isAdmin: user.isAdmin,
            permissions
        };

        next();
    } catch (error) {
        if (error instanceof jwt.JsonWebTokenError ||
            error instanceof jwt.TokenExpiredError) {
            logger.warn("JWT authentication failed", {
                reason: error.message
            });

            next(new ApiError(401, "Invalid or expired token"));
            return;
        }

        next(error);
    }
};

export default authenticate;
