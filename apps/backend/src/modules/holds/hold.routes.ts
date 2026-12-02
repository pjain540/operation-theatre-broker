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

/**
 * @swagger
 * /api/v1/holds:
 *   post:
 *     summary: Create a 10-minute soft hold across 4 resources
 *     tags: [Holds]
 *     parameters:
 *       - in: header
 *         name: Idempotency-Key
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [patientReference, surgeryName, theatreId, surgeonId, anaesthetistId, equipmentKitId, startTime, endTime, priority]
 *             properties:
 *               patientReference: { type: string }
 *               surgeryName: { type: string }
 *               theatreId: { type: string }
 *               surgeonId: { type: string }
 *               anaesthetistId: { type: string }
 *               equipmentKitId: { type: string }
 *               startTime: { type: string, format: date-time }
 *               endTime: { type: string, format: date-time }
 *               priority: { type: string, enum: [ELECTIVE, URGENT, EMERGENCY] }
 *     responses:
 *       201: { description: Hold created }
 *       409: { description: Resource conflict or idempotency mismatch }
 */
router.post(
    "/",
    authenticate,
    writeLimiter,
    authorize(UserRole.SCHEDULER, UserRole.EMERGENCY_COORDINATOR),
    validate(createBookingSchema),
    createHold
);

/**
 * @swagger
 * /api/v1/holds/{id}/confirm:
 *   post:
 *     summary: Confirm an active hold into a CONFIRMED booking
 *     tags: [Holds]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               version: { type: integer }
 *     responses:
 *       200: { description: Hold confirmed }
 *       409: { description: Hold expired or optimistic concurrency conflict }
 */
router.post(
    "/:id/confirm",
    authenticate,
    writeLimiter,
    authorize(UserRole.SCHEDULER, UserRole.EMERGENCY_COORDINATOR),
    validate(confirmHoldSchema),
    confirmHold
);

export default router;
