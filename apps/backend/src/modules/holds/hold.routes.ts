import { Router } from "express";

import authenticate from "../../middleware/auth.middleware";
import authorize from "../../middleware/role.middleware";
import validate from "../../middleware/validate.middleware";
import { writeLimiter } from "../../middleware/rateLimit.middleware";
import { UserRole } from "../users/user.types";
import {
    confirmHoldSchema,
    createBookingSchema
} from "../bookings/booking.schema";
import { confirmHold, createHold } from "./hold.controller";

const router = Router();

router.post(
    "/",
    authenticate,
    writeLimiter,
    authorize(UserRole.SCHEDULER, UserRole.EMERGENCY_COORDINATOR),
    validate(createBookingSchema),
    createHold
);

router.post(
    "/:id/confirm",
    authenticate,
    writeLimiter,
    authorize(UserRole.SCHEDULER, UserRole.EMERGENCY_COORDINATOR),
    validate(confirmHoldSchema),
    confirmHold
);

export default router;
