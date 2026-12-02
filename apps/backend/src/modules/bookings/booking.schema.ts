import { z } from "zod";
import { BookingPriority } from "./booking.types";

const objectIdSchema = z
    .string()
    .regex(/^[0-9a-fA-F]{24}$/, "Invalid MongoDB resource ID");

export const createBookingSchema = z.object({
    body: z
        .object({
            patientReference: z.string().trim().min(2).max(100),
            surgeryName: z.string().trim().min(2).max(150),

            theatreId: objectIdSchema,
            surgeonId: objectIdSchema,
            anaesthetistId: objectIdSchema,
            equipmentKitId: objectIdSchema,

            startTime: z.string().datetime({ offset: true }),
            endTime: z.string().datetime({ offset: true }),

            priority: z.nativeEnum(BookingPriority)
        })
        .strict()
        .refine((data) => new Date(data.endTime) > new Date(data.startTime), {
            message: "End time must be after start time",
            path: ["endTime"]
        }),

    params: z.object({}),
    query: z.object({
        dryRun: z.enum(["true", "false"]).optional()
    })
});

export const rescheduleBookingSchema = z.object({
    body: z
        .object({
            patientReference: z.string().trim().min(2).max(100).optional(),
            surgeryName: z.string().trim().min(2).max(150).optional(),
            theatreId: objectIdSchema.optional(),
            surgeonId: objectIdSchema.optional(),
            anaesthetistId: objectIdSchema.optional(),
            equipmentKitId: objectIdSchema.optional(),
            priority: z.nativeEnum(BookingPriority).optional(),
            startTime: z.string().datetime({ offset: true }),
            endTime: z.string().datetime({ offset: true }),
            version: z.number().int().min(0)
        })
        .strict()
        .refine((data) => new Date(data.endTime) > new Date(data.startTime), {
            message: "End time must be after start time",
            path: ["endTime"]
        }),
    params: z.object({
        id: objectIdSchema
    }),
    query: z.object({
        dryRun: z.enum(["true", "false"]).optional()
    })
});

export const cancelBookingSchema = z.object({
    body: z
        .object({
            version: z.number().int().min(0)
        })
        .strict(),
    params: z.object({
        id: objectIdSchema
    }),
    query: z.object({})
});

export const confirmHoldSchema = z.object({
    body: z
        .object({
            version: z.number().int().min(0).optional()
        })
        .strict()
        .optional(),
    params: z.object({
        id: objectIdSchema
    }),
    query: z.object({})
});
