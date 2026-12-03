import { Request, Response, NextFunction } from "express";

import {
    confirmBookingHold,
    createBookingHold
} from "../bookings/booking.service";
import { ApiError } from "../../utils/ApiError";
import { idempotencyKeySchema } from "../idempotency/idempotency.schema";

export const createHold = async (
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        if (!req.user) {
            throw new ApiError(401, "Authentication required");
        }

        const keyResult = idempotencyKeySchema.safeParse(
            req.header("Idempotency-Key")
        );

        if (!keyResult.success) {
            throw new ApiError(
                400,
                "A valid Idempotency-Key header is required"
            );
        }

        const {
            patientReference,
            surgeryName,
            theatreId,
            surgeonId,
            anaesthetistId,
            equipmentKitId,
            startTime,
            endTime,
            priority
        } = req.body;

        const result = await createBookingHold(
            {
                patientReference,
                surgeryName,
                theatreId,
                surgeonId,
                anaesthetistId,
                equipmentKitId,
                startTime: new Date(startTime),
                endTime: new Date(endTime),
                priority
            },
            {
                userId: req.user.userId,
                roles: req.user.roles,
                isAdmin: req.user.isAdmin,
                permissions: req.user.permissions
            },
            {
                userId: req.user.userId,
                key: keyResult.data
            }
        );

        res.status(result.responseStatus).json(result.responseBody);
    } catch (error) {
        next(error);
    }
};

export const confirmHold = async (
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        if (!req.user) {
            throw new ApiError(401, "Authentication required");
        }

        const holdId = String(req.params.id);
        const expectedVersion =
            typeof req.body?.version === "number" ? req.body.version : undefined;

        const confirmed = await confirmBookingHold(
            holdId,
            {
                userId: req.user.userId,
                roles: req.user.roles,
                isAdmin: req.user.isAdmin,
                permissions: req.user.permissions
            },
            expectedVersion
        );

        res.status(200).json({
            success: true,
            message: "Hold confirmed into booking",
            data: confirmed
        });
    } catch (error) {
        next(error);
    }
};
