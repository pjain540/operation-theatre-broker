export type Priority = "ELECTIVE" | "URGENT" | "EMERGENCY";

export type BookingStatus =
    | "HELD"
    | "CONFIRMED"
    | "CANCELLED"
    | "EXPIRED"
    | "BUMPED"
    | "NEEDS_MANUAL_ACTION";

export type ResourceRole =
    | "THEATRE"
    | "SURGEON"
    | "ANAESTHETIST"
    | "EQUIPMENT_KIT";

export interface ResourceSpec {
    id: string;
    name: string;
    type: ResourceRole;
    turnoverBufferMinutes: number;
}

export interface ResourceAssignments {
    theatreId: string;
    surgeonId: string;
    anaesthetistId: string;
    equipmentKitId: string;
}

export interface ScheduledBooking {
    id: string;
    patientReference: string;
    surgeryName: string;
    theatreId: string;
    surgeonId: string;
    anaesthetistId: string;
    equipmentKitId: string;
    startMs: number;
    endMs: number;
    priority: Priority;
    status: BookingStatus;
    holdExpiresAtMs?: number;
}

export interface CandidateBooking {
    id?: string;
    patientReference: string;
    surgeryName: string;
    theatreId: string;
    surgeonId: string;
    anaesthetistId: string;
    equipmentKitId: string;
    startMs: number;
    endMs: number;
    priority: Priority;
}

export interface ConflictDetail {
    bookingId: string;
    resourceId: string;
    resourceName: string;
    priority: Priority;
    status: BookingStatus;
}

export interface BumpedMove {
    bookingId: string;
    patientReference: string;
    surgeryName: string;
    priority: Priority;
    depth: number;
    originalStartMs: number;
    originalEndMs: number;
    newStartMs: number | null;
    newEndMs: number | null;
    delayMinutes: number | null;
    outcome: "RESCHEDULED" | "NEEDS_MANUAL_ACTION";
}

export interface CascadeSimulationResult {
    allowed: boolean;
    reason?: string;
    maxDepthReached: number;
    bumpedMoves: BumpedMove[];
    blockingConflicts: ConflictDetail[];
    totalDelayMinutes: number;
}

export interface CascadeOptions {
    nowMs: number;
    maxDepth?: number;
    rescheduleWindowHours?: number;
    slotStepMinutes?: number;
}
