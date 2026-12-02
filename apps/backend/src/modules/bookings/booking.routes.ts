import { Router } from "express";

import {
    cancelBooking,
    createBooking,
    getBookings,
    rescheduleBooking
} from "./booking.controller";
import {
    cancelBookingSchema,
    createBookingSchema,
    rescheduleBookingSchema
} from "./booking.schema";

import validate from "../../middleware/validate.middleware";
import authenticate from "../../middleware/auth.middleware";
import authorize from "../../middleware/role.middleware";
import { writeLimiter } from "../../middleware/rateLimit.middleware";
import { UserRole } from "../users/user.types";

const router = Router();

router.get(
    "/",
    authenticate,
    authorize(
        UserRole.SCHEDULER,
        UserRole.EMERGENCY_COORDINATOR,
        UserRole.AUDITOR
    ),
    getBookings
);

router.post(
    "/",
    authenticate,
    writeLimiter,
    authorize(UserRole.SCHEDULER, UserRole.EMERGENCY_COORDINATOR),
    validate(createBookingSchema),
    createBooking
);

router.patch(
    "/:id",
    authenticate,
    writeLimiter,
    authorize(UserRole.SCHEDULER, UserRole.EMERGENCY_COORDINATOR),
    validate(rescheduleBookingSchema),
    rescheduleBooking
);

router.post(
    "/:id/cancel",
    authenticate,
    writeLimiter,
    authorize(UserRole.SCHEDULER, UserRole.EMERGENCY_COORDINATOR),
    validate(cancelBookingSchema),
    cancelBooking
);

export default router;
