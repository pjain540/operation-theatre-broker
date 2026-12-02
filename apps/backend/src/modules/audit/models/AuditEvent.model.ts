import mongoose, { Document, Schema } from "mongoose";
import { AuditEventType } from "../audit.types";

export interface IAuditEvent extends Document {
    sequence: number;
    eventType: AuditEventType;
    bookingId: string;
    actorId: string;
    timestamp: Date;
    payload: Record<string, unknown>;
    prevHash: string;
    hash: string;
}

const auditEventSchema = new Schema<IAuditEvent>(
    {
        sequence: {
            type: Number,
            required: true,
            unique: true
        },
        eventType: {
            type: String,
            enum: Object.values(AuditEventType),
            required: true
        },
        bookingId: {
            type: String,
            required: true,
            index: true
        },
        actorId: {
            type: String,
            required: true
        },
        timestamp: {
            type: Date,
            required: true
        },
        payload: {
            type: Schema.Types.Mixed,
            required: true
        },
        prevHash: {
            type: String,
            required: true
        },
        hash: {
            type: String,
            required: true
        }
    },
    { versionKey: false }
);

const AuditEvent = mongoose.model<IAuditEvent>(
    "AuditEvent",
    auditEventSchema
);

export default AuditEvent;
