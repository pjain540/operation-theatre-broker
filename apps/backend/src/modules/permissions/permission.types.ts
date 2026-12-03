import { UserRole } from "../users/user.types";

export enum Permission {
    BOOKINGS_READ = "BOOKINGS_READ",
    BOOKINGS_WRITE = "BOOKINGS_WRITE",
    BOOKINGS_EMERGENCY = "BOOKINGS_EMERGENCY",
    HOLDS_WRITE = "HOLDS_WRITE",
    RESOURCES_READ = "RESOURCES_READ",
    RESOURCES_WRITE = "RESOURCES_WRITE",
    AUDIT_READ = "AUDIT_READ",
    AUDIT_VERIFY = "AUDIT_VERIFY"
}

export const ALL_PERMISSIONS: Permission[] = Object.values(Permission);

export const PERMISSION_DESCRIPTIONS: Record<Permission, string> = {
    [Permission.BOOKINGS_READ]: "View OT schedule timeline and bookings list",
    [Permission.BOOKINGS_WRITE]: "Create, edit, reschedule, and cancel bookings",
    [Permission.BOOKINGS_EMERGENCY]:
        "Create EMERGENCY bookings and preempt/bump lower-priority surgeries",
    [Permission.HOLDS_WRITE]: "Create and confirm 10-minute soft holds",
    [Permission.RESOURCES_READ]:
        "View theatres, surgeons, anaesthetists, and equipment kits",
    [Permission.RESOURCES_WRITE]:
        "Create and update hospital resources and status",
    [Permission.AUDIT_READ]: "View hash-chained audit ledger events",
    [Permission.AUDIT_VERIFY]: "Run SHA-256 audit chain integrity verification"
};

export const DEFAULT_ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
    [UserRole.SCHEDULER]: [
        Permission.BOOKINGS_READ,
        Permission.BOOKINGS_WRITE,
        Permission.HOLDS_WRITE,
        Permission.RESOURCES_READ,
        Permission.RESOURCES_WRITE
    ],
    [UserRole.EMERGENCY_COORDINATOR]: [
        Permission.BOOKINGS_READ,
        Permission.BOOKINGS_WRITE,
        Permission.BOOKINGS_EMERGENCY,
        Permission.HOLDS_WRITE,
        Permission.RESOURCES_READ,
        Permission.RESOURCES_WRITE
    ],
    [UserRole.AUDITOR]: [
        Permission.BOOKINGS_READ,
        Permission.RESOURCES_READ,
        Permission.AUDIT_READ,
        Permission.AUDIT_VERIFY
    ]
};
