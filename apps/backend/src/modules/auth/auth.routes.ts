import { Router } from "express";

import {
    assignUserRoles,
    deleteUser,
    forgotPassword,
    listUsers,
    loginUser,
    registerUser,
    resetPassword,
    updateUser,
    updateUserStatus
} from "./auth.controller";
import validate from "../../middleware/validate.middleware";
import {
    assignRolesSchema,
    forgotPasswordSchema,
    loginSchema,
    registerSchema,
    resetPasswordSchema
} from "./auth.schema";
import authenticate from "../../middleware/auth.middleware";
import requireAdmin from "../../middleware/admin.middleware";
import { authLimiter } from "../../middleware/rateLimit.middleware";

const router = Router();

/**
 * @swagger
 * /api/v1/auth/register:
 *   post:
 *     summary: Register a new user (defaults to SCHEDULER role)
 *     tags: [Auth]
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, email, password]
 *             properties:
 *               name: { type: string }
 *               email: { type: string, format: email }
 *               password: { type: string, minLength: 8 }
 *     responses:
 *       201: { description: User registered }
 *       409: { description: Email already registered }
 */
router.post(
    "/register",
    authLimiter,
    validate(registerSchema),
    registerUser
);

/**
 * @swagger
 * /api/v1/auth/login:
 *   post:
 *     summary: Authenticate user and return JWT token
 *     tags: [Auth]
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, password]
 *             properties:
 *               email: { type: string, format: email }
 *               password: { type: string }
 *     responses:
 *       200: { description: Login successful }
 *       401: { description: Invalid credentials }
 */
router.post(
    "/login",
    authLimiter,
    validate(loginSchema),
    loginUser
);

/**
 * @swagger
 * /api/v1/auth/forgot-password:
 *   post:
 *     summary: Generate a 15-minute password reset token
 *     tags: [Auth]
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email]
 *             properties:
 *               email: { type: string, format: email }
 *     responses:
 *       200: { description: Reset token generated }
 */
router.post(
    "/forgot-password",
    authLimiter,
    validate(forgotPasswordSchema),
    forgotPassword
);

/**
 * @swagger
 * /api/v1/auth/reset-password:
 *   post:
 *     summary: Reset password using a valid reset token
 *     tags: [Auth]
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [token, newPassword]
 *             properties:
 *               token: { type: string }
 *               newPassword: { type: string, minLength: 8 }
 *     responses:
 *       200: { description: Password reset successfully }
 *       400: { description: Invalid or expired token }
 */
router.post(
    "/reset-password",
    authLimiter,
    validate(resetPasswordSchema),
    resetPassword
);

/**
 * @swagger
 * /api/v1/auth/users:
 *   get:
 *     summary: List all users (Admin only)
 *     tags: [Users]
 *     responses:
 *       200: { description: List of users }
 *       403: { description: Admin access required }
 */
router.get(
    "/users",
    authenticate,
    requireAdmin,
    listUsers
);

/**
 * @swagger
 * /api/v1/auth/users/{userId}/roles:
 *   patch:
 *     summary: Assign roles to a user (Admin only)
 *     tags: [Users]
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [roles]
 *             properties:
 *               roles:
 *                 type: array
 *                 items:
 *                   type: string
 *                   enum: [SCHEDULER, EMERGENCY_COORDINATOR, AUDITOR]
 *     responses:
 *       200: { description: Roles updated }
 */
router.patch(
    "/users/:userId/roles",
    authenticate,
    requireAdmin,
    validate(assignRolesSchema),
    assignUserRoles
);

/**
 * @swagger
 * /api/v1/auth/users/{userId}/status:
 *   patch:
 *     summary: Activate or deactivate a non-admin user (Admin only)
 *     tags: [Users]
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [isActive]
 *             properties:
 *               isActive: { type: boolean }
 *     responses:
 *       200: { description: Status updated }
 */
router.patch(
    "/users/:userId/status",
    authenticate,
    requireAdmin,
    updateUserStatus
);

/**
 * @swagger
 * /api/v1/auth/users/{userId}:
 *   patch:
 *     summary: Update user name or email (Admin only)
 *     tags: [Users]
 *     parameters:
 *       - in: path
 *         name: userId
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
 *               email: { type: string, format: email }
 *     responses:
 *       200: { description: User updated }
 *   delete:
 *     summary: Delete a non-admin user (Admin only)
 *     tags: [Users]
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200: { description: User deleted }
 */
router.patch(
    "/users/:userId",
    authenticate,
    requireAdmin,
    updateUser
);

router.delete(
    "/users/:userId",
    authenticate,
    requireAdmin,
    deleteUser
);

export default router;
