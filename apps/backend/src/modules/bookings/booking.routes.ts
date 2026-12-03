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
import requirePermission from "../../middleware/permission.middleware";
import { writeLimiter } from "../../middleware/rateLimit.middleware";
import { Permission } from "../permissions/permission.types";

const router = Router();

/**
 * @swagger
 * /api/v1/bookings:
 *   get:
 *     summary: List bookings (lazily expires stale holds on read)
 *     tags: [Bookings]
 *     parameters:
 *       - in: query
 *         name: from
 *         schema: { type: string, format: date-time }
 *       - in: query
 *         name: to
 *         schema: { type: string, format: date-time }
 *       - in: query
 *         name: status
 *         schema: { type: string, enum: [HELD, CONFIRMED, CANCELLED, EXPIRED, BUMPED, NEEDS_MANUAL_ACTION] }
 *     responses:
 *       200: { description: List of bookings }
 *   post:
 *     summary: Create a confirmed multi-resource booking (supports dryRun=true and priority preemption)
 *     tags: [Bookings]
 *     parameters:
 *       - in: header
 *         name: Idempotency-Key
 *         required: false
 *         schema: { type: string }
 *         description: Required when dryRun is not true
 *       - in: query
 *         name: dryRun
 *         schema: { type: string, enum: ["true", "false"] }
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
 *       201: { description: Booking confirmed }
 *       200: { description: Dry-run cascade preview }
 *       403: { description: Insufficient role permissions }
 *       409: { description: Resource conflict, cascade depth > 4, or idempotency mismatch }
 */
router.get(
    "/",
    authenticate,
    requirePermission(Permission.BOOKINGS_READ),
    getBookings
);

router.post(
    "/",
    authenticate,
    writeLimiter,
    requirePermission(Permission.BOOKINGS_WRITE, Permission.BOOKINGS_EMERGENCY),
    validate(createBookingSchema),
    createBooking
);

/**
 * @swagger
 * /api/v1/bookings/{id}:
 *   patch:
 *     summary: Reschedule or edit a booking with optimistic concurrency (version)
 *     tags: [Bookings]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *       - in: query
 *         name: dryRun
 *         schema: { type: string, enum: ["true", "false"] }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [startTime, endTime, version]
 *             properties:
 *               startTime: { type: string, format: date-time }
 *               endTime: { type: string, format: date-time }
 *               version: { type: integer }
 *               patientReference: { type: string }
 *               surgeryName: { type: string }
 *               theatreId: { type: string }
 *               surgeonId: { type: string }
 *               anaesthetistId: { type: string }
 *               equipmentKitId: { type: string }
 *               priority: { type: string, enum: [ELECTIVE, URGENT, EMERGENCY] }
 *     responses:
 *       200: { description: Booking updated or dry-run preview }
 *       409: { description: Stale version or resource conflict }
 */
router.patch(
    "/:id",
    authenticate,
    writeLimiter,
    requirePermission(Permission.BOOKINGS_WRITE, Permission.BOOKINGS_EMERGENCY),
    validate(rescheduleBookingSchema),
    rescheduleBooking
);

/**
 * @swagger
 * /api/v1/bookings/{id}/cancel:
 *   post:
 *     summary: Cancel a booking with optimistic concurrency (version)
 *     tags: [Bookings]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [version]
 *             properties:
 *               version: { type: integer }
 *     responses:
 *       200: { description: Booking cancelled }
 *       409: { description: Optimistic concurrency conflict }
 */
router.post(
    "/:id/cancel",
    authenticate,
    writeLimiter,
    requirePermission(Permission.BOOKINGS_WRITE, Permission.BOOKINGS_EMERGENCY),
    validate(cancelBookingSchema),
    cancelBooking
);

export default router;
