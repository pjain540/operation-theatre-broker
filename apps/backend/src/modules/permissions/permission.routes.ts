import { Router } from "express";
import authenticate from "../../middleware/auth.middleware";
import requireAdmin from "../../middleware/admin.middleware";
import validate from "../../middleware/validate.middleware";
import {
    getAllRolePermissions,
    getMyPermissions,
    resetRolePermissions,
    setRolePermissions,
    updateRolePermissionsSchema
} from "./permission.controller";

const router = Router();

/**
 * @swagger
 * /api/v1/permissions/me:
 *   get:
 *     summary: Get current user's effective permissions
 *     tags: [Permissions]
 *     responses:
 *       200: { description: Effective permissions list }
 */
router.get("/me", authenticate, getMyPermissions);

/**
 * @swagger
 * /api/v1/permissions:
 *   get:
 *     summary: Get all permissions, defaults, and role assignments (Admin only)
 *     tags: [Permissions]
 *     responses:
 *       200: { description: Role-permission matrix }
 */
router.get("/", authenticate, requireAdmin, getAllRolePermissions);

/**
 * @swagger
 * /api/v1/permissions/{role}:
 *   patch:
 *     summary: Update permissions assigned to a role (Admin only)
 *     tags: [Permissions]
 *     parameters:
 *       - in: path
 *         name: role
 *         required: true
 *         schema: { type: string, enum: [SCHEDULER, EMERGENCY_COORDINATOR, AUDITOR] }
 *     responses:
 *       200: { description: Permissions updated }
 */
router.patch(
    "/:role",
    authenticate,
    requireAdmin,
    validate(updateRolePermissionsSchema),
    setRolePermissions
);

/**
 * @swagger
 * /api/v1/permissions/reset:
 *   post:
 *     summary: Reset all role permissions to default mappings (Admin only)
 *     tags: [Permissions]
 *     responses:
 *       200: { description: Permissions reset to defaults }
 */
router.post("/reset", authenticate, requireAdmin, resetRolePermissions);

export default router;
