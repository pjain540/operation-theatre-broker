
import { RequestHandler } from "express";
import { UserRole } from "../modules/users/user.types";
import { ApiError } from "../utils/ApiError";

const authorize = (...allowedRoles: UserRole[]): RequestHandler => {
    return (req, _res, next) => {
        if (!req.user) {
            return next(new ApiError(401, "Authentication required"));
        }

        if (req.user.isAdmin) {
            return next();
        }

        const hasPermission = req.user.roles.some((role) =>
            allowedRoles.includes(role)
        );

        if (!hasPermission) {
            return next(
                new ApiError(403, "You do not have permission to perform this action")
            );
        }

        next();
    };
};

export default authorize;
