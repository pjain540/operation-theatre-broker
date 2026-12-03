import { Request, Response, NextFunction } from "express";

import {
    cancelBooking as cancelBookingService,
    createBooking as createBookingService,
    listBookings as listBookingsService,
    rescheduleBooking as rescheduleBookingService
} from "./booking.service";
import { BookingStatus } from "./booking.types";
import { ApiError } from "../../utils/ApiError";
import { idempotencyKeySchema } from "../idempotency/idempotency.schema";

export const createBooking = async (
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        if (!req.user) {
            throw new ApiError(401, "Authentication required");
        }

        const dryRun = req.query.dryRun === "true";
        let idempotency: { userId: string; key: string } | undefined;

        if (!dryRun) {
            const keyResult = idempotencyKeySchema.safeParse(
                req.header("Idempotency-Key")
            );
            if (!keyResult.success) {
                throw new ApiError(
                    400,
                    "A valid Idempotency-Key header is required"
                );
            }
            idempotency = {
                userId: req.user.userId,
                key: keyResult.data
            };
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

        const result = await createBookingService(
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
                dryRun,
                idempotency
            }
        );

        res.status(result.responseStatus).json(result.responseBody);
    } catch (error) {
        next(error);
    }
};

export const getBookings = async (
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        const from =
            typeof req.query.from === "string"
                ? new Date(req.query.from)
                : undefined;
        const to =
            typeof req.query.to === "string"
                ? new Date(req.query.to)
                : undefined;
        const status =
            typeof req.query.status === "string"
                ? (req.query.status as BookingStatus)
                : undefined;

        const bookings = await listBookingsService({ from, to, status });

        res.status(200).json({
            success: true,
            data: bookings
        });
    } catch (error) {
        next(error);
    }
};

export const rescheduleBooking = async (
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        if (!req.user) {
            throw new ApiError(401, "Authentication required");
        }

        const bookingId = String(req.params.id);
        const dryRun = req.query.dryRun === "true";

        const result = await rescheduleBookingService(
            bookingId,
            {
                patientReference: req.body.patientReference,
                surgeryName: req.body.surgeryName,
                theatreId: req.body.theatreId,
                surgeonId: req.body.surgeonId,
                anaesthetistId: req.body.anaesthetistId,
                equipmentKitId: req.body.equipmentKitId,
                priority: req.body.priority,
                startTime: new Date(req.body.startTime),
                endTime: new Date(req.body.endTime),
                version: req.body.version
            },
            {
                userId: req.user.userId,
                roles: req.user.roles,
                isAdmin: req.user.isAdmin,
                permissions: req.user.permissions
            },
            dryRun
        );

        res.status(result.status).json(result.body);
    } catch (error) {
        next(error);
    }
};

export const cancelBooking = async (
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        if (!req.user) {
            throw new ApiError(401, "Authentication required");
        }

        const bookingId = String(req.params.id);
        const cancelled = await cancelBookingService(
            bookingId,
            req.body.version,
            {
                userId: req.user.userId,
                roles: req.user.roles,
                isAdmin: req.user.isAdmin,
                permissions: req.user.permissions
            }
        );

        res.status(200).json({
            success: true,
            data: cancelled
        });
    } catch (error) {
        next(error);
    }
};
