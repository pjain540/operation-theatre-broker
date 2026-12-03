import {
    BookingStatus,
    BumpedMove,
    Priority,
    ResourceRole
} from "@ot-broker/scheduling-rules";

export type UserRole = "SCHEDULER" | "EMERGENCY_COORDINATOR" | "AUDITOR";

export type Permission =
    | "BOOKINGS_READ"
    | "BOOKINGS_WRITE"
    | "BOOKINGS_EMERGENCY"
    | "HOLDS_WRITE"
    | "RESOURCES_READ"
    | "RESOURCES_WRITE"
    | "AUDIT_READ"
    | "AUDIT_VERIFY";

export interface AuthUser {
    id: string;
    name: string;
    email: string;
    roles: UserRole[];
    isAdmin?: boolean;
    permissions?: Permission[];
}

export interface RolePermissionsMatrixDto {
    allPermissions: Permission[];
    descriptions: Record<Permission, string>;
    defaults: Record<UserRole, Permission[]>;
    rolePermissions: Record<UserRole, Permission[]>;
}

export interface UserDto {
    _id: string;
    name: string;
    email: string;
    roles: UserRole[];
    isActive: boolean;
    isAdmin: boolean;
    createdAt: string;
}

export interface ResourceDto {
    _id: string;
    name: string;
    type: ResourceRole;
    status: "ACTIVE" | "INACTIVE" | "MAINTENANCE";
    turnoverBufferMinutes: number;
}

export interface BookingDto {
    _id: string;
    patientReference: string;
    surgeryName: string;
    theatreId: string;
    surgeonId: string;
    anaesthetistId: string;
    equipmentKitId: string;
    startTime: string;
    endTime: string;
    priority: Priority;
    status: BookingStatus;
    holdExpiresAt?: string;
    version: number;
}

export interface DryRunResponse {
    success: boolean;
    dryRun: true;
    data: {
        allowed: boolean;
        reason?: string;
        maxDepthReached: number;
        totalDelayMinutes: number;
        bumpedMoves: BumpedMove[];
    };
}

export interface AuditVerifyResult {
    valid: boolean;
    checkedCount: number;
    fromSequence: number | null;
    toSequence: number | null;
    firstInvalidSequence?: number;
    reason?: string;
}

export interface AuditEventDto {
    _id: string;
    sequence: number;
    eventType: string;
    bookingId: string;
    actorId: string;
    timestamp: string;
    payload: Record<string, unknown>;
    prevHash: string;
    hash: string;
}
