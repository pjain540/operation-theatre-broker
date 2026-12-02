import { Router } from "express";

import authenticate from "../../middleware/auth.middleware";
import authorize from "../../middleware/role.middleware";
import validate from "../../middleware/validate.middleware";
import { UserRole } from "../users/user.types";
import { getAuditEvents, verifyAudit } from "./audit.controller";
import { verifyAuditSchema } from "./audit.schema";

const router = Router();

/**
 * @swagger
 * /api/v1/audit/verify:
 *   get:
 *     summary: Verify SHA-256 hash-chained audit ledger integrity (Auditor only)
 *     tags: [Audit]
 *     parameters:
 *       - in: query
 *         name: from
 *         schema: { type: integer, minimum: 1 }
 *       - in: query
 *         name: to
 *         schema: { type: integer, minimum: 1 }
 *     responses:
 *       200: { description: Audit chain is valid }
 *       403: { description: Auditor role required }
 *       409: { description: Tampered or missing audit event detected }
 */
router.get(
    "/verify",
    authenticate,
    authorize(UserRole.AUDITOR),
    validate(verifyAuditSchema),
    verifyAudit
);

/**
 * @swagger
 * /api/v1/audit:
 *   get:
 *     summary: List recent audit ledger events (Auditor only)
 *     tags: [Audit]
 *     parameters:
 *       - in: query
 *         name: limit
 *         schema: { type: integer, maximum: 500 }
 *       - in: query
 *         name: bookingId
 *         schema: { type: string }
 *     responses:
 *       200: { description: List of audit events }
 *       403: { description: Auditor role required }
 */
router.get(
    "/",
    authenticate,
    authorize(UserRole.AUDITOR),
    getAuditEvents
);

export default router;
