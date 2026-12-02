import { z } from "zod";
import { ResourceStatus, ResourceType } from "./resource.types";

export const createResourceSchema = z.object({
    body: z.object({
        name: z.string().trim().min(2).max(100),
        type: z.nativeEnum(ResourceType),
        turnoverBufferMinutes: z.number().int().min(0).max(1440).default(0)
    }),
    params: z.object({}),
    query: z.object({})
});

export const getResourcesSchema = z.object({
    body: z.object({}).optional(),
    params: z.object({}),
    query: z.object({
        type: z.nativeEnum(ResourceType).optional(),
        status: z.nativeEnum(ResourceStatus).optional()
    })
});

export const updateResourceSchema = z.object({
    body: z.object({
        name: z.string().trim().min(2).max(100).optional(),
        status: z.nativeEnum(ResourceStatus).optional(),
        turnoverBufferMinutes: z.number().int().min(0).max(1440).optional()
    }).strict().refine(
        (data) => Object.keys(data).length > 0,
        "At least one field must be provided"
    ),
    params: z.object({
        resourceId: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid resource ID")
    }),
    query: z.object({})
});

export const getResourceByIdSchema = z.object({
    body: z.object({}),
    params: z.object({
        resourceId: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid resource ID")
    }),
    query: z.object({})
});