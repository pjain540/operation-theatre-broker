
import { Router } from "express";

import {
    assignUserRoles,
    listUsers,
    loginUser,
    registerUser,
    updateUserStatus
} from "./auth.controller";
import validate from "../../middleware/validate.middleware";
import { assignRolesSchema, loginSchema, registerSchema } from "./auth.schema";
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

export default router;
