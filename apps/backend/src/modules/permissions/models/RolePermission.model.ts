import mongoose, { Document, Schema } from "mongoose";
import { UserRole } from "../../users/user.types";
import { Permission } from "../permission.types";

export interface IRolePermission extends Document {
    role: UserRole;
    permissions: Permission[];
    updatedAt: Date;
}

const rolePermissionSchema = new Schema<IRolePermission>(
    {
        role: {
            type: String,
            enum: Object.values(UserRole),
            required: true,
            unique: true
        },
        permissions: {
            type: [String],
            enum: Object.values(Permission),
            default: []
        }
    },
    { timestamps: true }
);

const RolePermission = mongoose.model<IRolePermission>(
    "RolePermission",
    rolePermissionSchema
);

export default RolePermission;
