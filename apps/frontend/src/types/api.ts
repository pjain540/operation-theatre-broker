import {
    BookingStatus,
    BumpedMove,
    Priority,
    ResourceRole
} from "@ot-broker/scheduling-rules";

export type UserRole = "SCHEDULER" | "EMERGENCY_COORDINATOR" | "AUDITOR";

export interface AuthUser {
    id: string;
    name: string;
    email: string;
    roles: UserRole[];
    isAdmin?: boolean;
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
