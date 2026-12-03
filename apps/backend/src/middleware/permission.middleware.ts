import { RequestHandler } from "express";
import { ApiError } from "../utils/ApiError";
import { Permission } from "../modules/permissions/permission.types";
import { getEffectivePermissions } from "../modules/permissions/permission.service";

const requirePermission = (
    ...requiredPermissions: Permission[]
): RequestHandler => {
    return async (req, _res, next) => {
        try {
            if (!req.user) {
                return next(new ApiError(401, "Authentication required"));
            }

            if (req.user.isAdmin) {
                return next();
            }

            const effective =
                req.user.permissions ??
                (await getEffectivePermissions(
                    req.user.roles,
                    req.user.isAdmin
                ));

            const hasAny = requiredPermissions.some((perm) =>
                effective.includes(perm)
            );

            if (!hasAny) {
                return next(
                    new ApiError(
                        403,
                        "You do not have permission to perform this action"
                    )
                );
            }

            next();
        } catch (error) {
            next(error);
        }
    };
};

export default requirePermission;
