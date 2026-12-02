import { Router } from "express";

import authenticate from "../../middleware/auth.middleware";
import authorize from "../../middleware/role.middleware";
import validate from "../../middleware/validate.middleware";
import { UserRole } from "../users/user.types";
import { getAuditEvents, verifyAudit } from "./audit.controller";
import { verifyAuditSchema } from "./audit.schema";

const router = Router();

router.get(
    "/verify",
    authenticate,
    authorize(UserRole.AUDITOR),
    validate(verifyAuditSchema),
    verifyAudit
);

router.get(
    "/",
    authenticate,
    authorize(UserRole.AUDITOR),
    getAuditEvents
);

export default router;
