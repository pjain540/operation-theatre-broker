import { Router } from "express";
import { createResource, getResourceById, getResources, updateResource } from "./resource.controller";
import validate from "../../middleware/validate.middleware";
import authenticate from "../../middleware/auth.middleware";
import authorize from "../../middleware/role.middleware";
import { createResourceSchema, getResourceByIdSchema, getResourcesSchema, updateResourceSchema } from "./resource.schema";
import { UserRole } from "../users/user.types";

const router = Router();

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