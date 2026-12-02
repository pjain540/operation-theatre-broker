
import { RequestHandler } from "express";
import { ApiError } from "../utils/ApiError";

const requireAdmin: RequestHandler = (req, _res, next) => {
    if (!req.user) {
        return next(new ApiError(401, "Authentication required"));
    }

    if (!req.user.isAdmin) {
        return next(new ApiError(403, "Admin access required"));
    }

    next();
};

export default requireAdmin;
