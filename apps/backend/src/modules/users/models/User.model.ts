
import mongoose, { Document, Schema } from "mongoose";
import { UserRole } from "../user.types";

export interface IUser extends Document {
    name: string;
    email: string;
    password: string;
    roles: UserRole[];
    isActive: boolean;
    isAdmin: boolean;
    resetPasswordTokenHash?: string;
    resetPasswordExpiresAt?: Date;
    createdAt: Date;
    updatedAt: Date;
}

const userSchema = new Schema<IUser>(
    {
        name: {
            type: String,
            required: true,
            trim: true
        },

        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true
        },

        password: {
            type: String,
            required: true,
            select: false
        },

        roles: {
            type: [String],
            enum: Object.values(UserRole),
            default: [UserRole.SCHEDULER]
        },

        isActive: {
            type: Boolean,
            default: true
        },
        isAdmin: {
            type: Boolean,
            default: false
        },
        resetPasswordTokenHash: {
            type: String,
            select: false
        },
        resetPasswordExpiresAt: {
            type: Date,
            select: false
        }
    },
    {
        timestamps: true
    }
);

const User = mongoose.model<IUser>("User", userSchema);

export default User;
