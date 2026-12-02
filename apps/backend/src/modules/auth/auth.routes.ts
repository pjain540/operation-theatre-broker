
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

router.post(
    "/register",
    authLimiter,
    validate(registerSchema),
    registerUser
);

router.post(
    "/login",
    authLimiter,
    validate(loginSchema),
    loginUser
);

router.post(
    "/forgot-password",
    authLimiter,
    validate(forgotPasswordSchema),
    forgotPassword
);

router.post(
    "/reset-password",
    authLimiter,
    validate(resetPasswordSchema),
    resetPassword
);

router.get(
    "/users",
    authenticate,
    requireAdmin,
    listUsers
);

router.patch(
    "/users/:userId/roles",
    authenticate,
    requireAdmin,
    validate(assignRolesSchema),
    assignUserRoles
);

router.patch(
    "/users/:userId/status",
    authenticate,
    requireAdmin,
    updateUserStatus
);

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
