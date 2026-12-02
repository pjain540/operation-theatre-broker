export type RealtimeEventType =
    | "CONNECTED"
    | "BOOKING_CREATED"
    | "HOLD_CREATED"
    | "HOLD_CONFIRMED"
    | "HOLD_EXPIRED"
    | "BOOKING_RESCHEDULED"
    | "BOOKING_BUMPED"
    | "BOOKING_CANCELLED"
    | "MANUAL_ACTION_REQUIRED";

export interface RealtimeEvent {
    id: string;
    type: RealtimeEventType;
    timestamp: string;
    payload: Record<string, unknown>;
}
