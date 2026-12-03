import { UserRole } from "../users/user.types";
import RolePermission from "./models/RolePermission.model";
import {
    ALL_PERMISSIONS,
    DEFAULT_ROLE_PERMISSIONS,
    Permission
} from "./permission.types";

export const getRolePermissionsMap = async (): Promise<
    Record<UserRole, Permission[]>
> => {
    const docs = await RolePermission.find({}).lean();
    const map: Record<UserRole, Permission[]> = {
        [UserRole.SCHEDULER]: [...DEFAULT_ROLE_PERMISSIONS[UserRole.SCHEDULER]],
        [UserRole.EMERGENCY_COORDINATOR]: [
            ...DEFAULT_ROLE_PERMISSIONS[UserRole.EMERGENCY_COORDINATOR]
        ],
        [UserRole.AUDITOR]: [...DEFAULT_ROLE_PERMISSIONS[UserRole.AUDITOR]]
    };

    for (const doc of docs) {
        const roleKey = doc.role as UserRole;
        map[roleKey] = doc.permissions as Permission[];
    }

    return map;
};

export const getEffectivePermissions = async (
    roles: UserRole[],
    isAdmin?: boolean
): Promise<Permission[]> => {
    if (isAdmin) {
        return [...ALL_PERMISSIONS];
    }

    const map = await getRolePermissionsMap();
    const effective = new Set<Permission>();

    for (const role of roles) {
        for (const perm of map[role] ?? []) {
            effective.add(perm);
        }
    }

    return Array.from(effective);
};

export const updateRolePermissions = async (
    role: UserRole,
    permissions: Permission[]
): Promise<Permission[]> => {
    const unique = Array.from(new Set(permissions));
    const updated = await RolePermission.findOneAndUpdate(
        { role },
        { $set: { permissions: unique } },
        { upsert: true, new: true }
    );
    return updated?.permissions ?? unique;
};

export const resetAllRolePermissions = async (): Promise<
    Record<UserRole, Permission[]>
> => {
    await RolePermission.deleteMany({});
    return getRolePermissionsMap();
};
