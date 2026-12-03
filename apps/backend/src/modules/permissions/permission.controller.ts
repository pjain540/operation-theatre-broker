import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { ApiError } from "../../utils/ApiError";
import { UserRole } from "../users/user.types";
import {
    ALL_PERMISSIONS,
    DEFAULT_ROLE_PERMISSIONS,
    PERMISSION_DESCRIPTIONS,
    Permission
} from "./permission.types";
import {
    getEffectivePermissions,
    getRolePermissionsMap,
    resetAllRolePermissions,
    updateRolePermissions
} from "./permission.service";

export const updateRolePermissionsSchema = z.object({
    body: z.object({
        permissions: z.array(z.nativeEnum(Permission))
    }),
    params: z.object({
        role: z.nativeEnum(UserRole)
    }),
    query: z.object({})
});

export const getMyPermissions = async (
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        if (!req.user) {
            throw new ApiError(401, "Authentication required");
        }
        const permissions = await getEffectivePermissions(
            req.user.roles,
            req.user.isAdmin
        );
        res.status(200).json({
            success: true,
            data: { permissions }
        });
    } catch (error) {
        next(error);
    }
};

export const getAllRolePermissions = async (
    _req: Request,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        const rolePermissions = await getRolePermissionsMap();
        res.status(200).json({
            success: true,
            data: {
                allPermissions: ALL_PERMISSIONS,
                descriptions: PERMISSION_DESCRIPTIONS,
                defaults: DEFAULT_ROLE_PERMISSIONS,
                rolePermissions
            }
        });
    } catch (error) {
        next(error);
    }
};

export const setRolePermissions = async (
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        const role = req.params.role as UserRole;
        const { permissions } = req.body as { permissions: Permission[] };
        const updated = await updateRolePermissions(role, permissions);

        res.status(200).json({
            success: true,
            message: `Permissions updated for ${role}`,
            data: { role, permissions: updated }
        });
    } catch (error) {
        next(error);
    }
};

export const resetRolePermissions = async (
    _req: Request,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        const rolePermissions = await resetAllRolePermissions();
        res.status(200).json({
            success: true,
            message: "All role permissions reset to defaults",
            data: { rolePermissions }
        });
    } catch (error) {
        next(error);
    }
};
