import mongoose, { Document, Schema, Types } from "mongoose";
import { BookingPriority, BookingStatus } from "../booking.types";

export interface IBooking extends Document {
    patientReference: string;
    surgeryName: string;

    theatreId: Types.ObjectId;
    surgeonId: Types.ObjectId;
    anaesthetistId: Types.ObjectId;
    equipmentKitId: Types.ObjectId;

    startTime: Date;
    endTime: Date;

    priority: BookingPriority;
    status: BookingStatus;

    holdExpiresAt?: Date;

    version: number;

    createdAt: Date;
    updatedAt: Date;
}

const bookingSchema = new Schema<IBooking>(
    {
        patientReference: {
            type: String,
            required: true,
            trim: true
        },

        surgeryName: {
            type: String,
            required: true,
            trim: true
        },

        theatreId: {
            type: Schema.Types.ObjectId,
            ref: "Resource",
            required: true
        },

        surgeonId: {
            type: Schema.Types.ObjectId,
            ref: "Resource",
            required: true
        },

        anaesthetistId: {
            type: Schema.Types.ObjectId,
            ref: "Resource",
            required: true
        },

        equipmentKitId: {
            type: Schema.Types.ObjectId,
            ref: "Resource",
            required: true
        },

        startTime: {
            type: Date,
            required: true
        },

        endTime: {
            type: Date,
            required: true
        },

        priority: {
            type: String,
            enum: Object.values(BookingPriority),
            required: true
        },

        status: {
            type: String,
            enum: Object.values(BookingStatus),
            default: BookingStatus.HELD
        },

        holdExpiresAt: {
            type: Date
        },

        version: {
            type: Number,
            default: 0
        }
    },
    {
        timestamps: true
    }
);

// Automatically increment version on document updates.
bookingSchema.set("versionKey", "version");

const Booking = mongoose.model<IBooking>("Booking", bookingSchema);

export default Booking;