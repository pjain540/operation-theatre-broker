
import mongoose, { Document, Schema, Types } from "mongoose";

export enum IdempotencyStatus {
    PROCESSING = "PROCESSING",
    COMPLETED = "COMPLETED"
}

export interface IIdempotency extends Document {
    userId: Types.ObjectId;
    key: string;
    requestHash: string;
    status: IdempotencyStatus;
    responseStatus?: number;
    responseBody?: Record<string, unknown>;
    createdAt: Date;
    updatedAt: Date;
}

const idempotencySchema = new Schema<IIdempotency>(
    {
        userId: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        key: {
            type: String,
            required: true,
            trim: true,
            maxlength: 255
        },

        requestHash: {
            type: String,
            required: true
        },

        status: {
            type: String,
            enum: Object.values(IdempotencyStatus),
            default: IdempotencyStatus.PROCESSING,
            required: true
        },

        responseStatus: {
            type: Number
        },

        responseBody: {
            type: Schema.Types.Mixed
        }
    },
    {
        timestamps: true
    }
);

idempotencySchema.index(
    { userId: 1, key: 1 },
    { unique: true, name: "unique_user_idempotency_key" }
);

const Idempotency = mongoose.model<IIdempotency>(
    "Idempotency",
    idempotencySchema
);

export default Idempotency;
