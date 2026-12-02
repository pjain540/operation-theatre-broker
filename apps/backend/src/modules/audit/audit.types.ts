export enum AuditEventType {
    CREATE = "CREATE",
    HOLD = "HOLD",
    CONFIRM = "CONFIRM",
    EXPIRE = "EXPIRE",
    BUMP = "BUMP",
    RESCHEDULE = "RESCHEDULE",
    CANCEL = "CANCEL"
}

export interface AppendAuditInput {
    eventType: AuditEventType;
    bookingId: string;
    actorId: string;
    timestamp: Date;
    payload: Record<string, unknown>;
}

export interface AuditVerifyResult {
    valid: boolean;
    checkedCount: number;
    fromSequence: number | null;
    toSequence: number | null;
    firstInvalidSequence?: number;
    reason?: string;
}
