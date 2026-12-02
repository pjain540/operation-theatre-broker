
import mongoose, { Document, Schema } from "mongoose";
import {
    ResourceType,
    ResourceStatus
} from "../resource.types";

export interface IResource extends Document {
    name: string;
    type: ResourceType;
    status: ResourceStatus;
    turnoverBufferMinutes: number;
    lockVersion: number;
    createdAt: Date;
    updatedAt: Date;
}

const resourceSchema = new Schema<IResource>(
    {
        name: {
            type: String,
            required: true,
            trim: true
        },

        type: {
            type: String,
            enum: Object.values(ResourceType),
            required: true
        },

        status: {
            type: String,
            enum: Object.values(ResourceStatus),
            default: ResourceStatus.ACTIVE
        },

        turnoverBufferMinutes: {
            type: Number,
            required: true,
            default: 0,
            min: 0
        },
        lockVersion: {
            type: Number,
            default: 0
        }
    },
    {
        timestamps: true
    }
);

// Same name can exist for different resource types,
// but duplicate names within one type are not allowed.
resourceSchema.index(
    { name: 1, type: 1 },
    { unique: true }
);

const Resource = mongoose.model<IResource>(
    "Resource",
    resourceSchema
);

export default Resource;
