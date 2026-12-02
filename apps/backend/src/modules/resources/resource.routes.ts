import { Router } from "express";
import {
    createResource,
    getResourceById,
    getResources,
    updateResource
} from "./resource.controller";
import validate from "../../middleware/validate.middleware";
import authenticate from "../../middleware/auth.middleware";
import authorize from "../../middleware/role.middleware";
import {
    createResourceSchema,
    getResourceByIdSchema,
    getResourcesSchema,
    updateResourceSchema
} from "./resource.schema";
import { UserRole } from "../users/user.types";

const router = Router();

/**
 * @swagger
 * /api/v1/resources:
 *   post:
 *     summary: Create a hospital resource (theatre, surgeon, anaesthetist, or equipment kit)
 *     tags: [Resources]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, type]
 *             properties:
 *               name: { type: string }
 *               type: { type: string, enum: [THEATRE, SURGEON, ANAESTHETIST, EQUIPMENT_KIT] }
 *               turnoverBufferMinutes: { type: integer, minimum: 0 }
 *     responses:
 *       201: { description: Resource created }
 *   get:
 *     summary: List hospital resources
 *     tags: [Resources]
 *     parameters:
 *       - in: query
 *         name: type
 *         schema: { type: string, enum: [THEATRE, SURGEON, ANAESTHETIST, EQUIPMENT_KIT] }
 *       - in: query
 *         name: status
 *         schema: { type: string, enum: [ACTIVE, INACTIVE, MAINTENANCE] }
 *     responses:
 *       200: { description: List of resources }
 */
router.post(
    "/",
    authenticate,
    authorize(UserRole.SCHEDULER, UserRole.EMERGENCY_COORDINATOR),
    validate(createResourceSchema),
    createResource
);

router.get(
    "/",
    authenticate,
    authorize(UserRole.SCHEDULER, UserRole.EMERGENCY_COORDINATOR, UserRole.AUDITOR),
    validate(getResourcesSchema),
    getResources
);

/**
 * @swagger
 * /api/v1/resources/{resourceId}:
 *   patch:
 *     summary: Update a resource status, name, or turnover buffer
 *     tags: [Resources]
 *     parameters:
 *       - in: path
 *         name: resourceId
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name: { type: string }
 *               status: { type: string, enum: [ACTIVE, INACTIVE, MAINTENANCE] }
 *               turnoverBufferMinutes: { type: integer }
 *     responses:
 *       200: { description: Resource updated }
 *   get:
 *     summary: Get a single resource by ID
 *     tags: [Resources]
 *     parameters:
 *       - in: path
 *         name: resourceId
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200: { description: Resource details }
 */
router.patch(
    "/:resourceId",
    authenticate,
    authorize(UserRole.SCHEDULER, UserRole.EMERGENCY_COORDINATOR),
    validate(updateResourceSchema),
    updateResource
);

router.get(
    "/:resourceId",
    authenticate,
    authorize(UserRole.SCHEDULER, UserRole.EMERGENCY_COORDINATOR),
    validate(getResourceByIdSchema),
    getResourceById
);

export default router;
