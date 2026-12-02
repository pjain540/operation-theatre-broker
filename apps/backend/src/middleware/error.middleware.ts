
import { ErrorRequestHandler } from "express";
import { ApiError } from "../utils/ApiError";
import logger from "../utils/logger";

const errorMiddleware: ErrorRequestHandler = (
    error,
    _req,
    res,
    _next
) => {
    let statusCode = 500;
    let message = "Internal server error";

    if (error instanceof ApiError) {
        statusCode = error.statusCode;
        message = error.message;
    }

    logger.error("API Error", {
        message: error.message,
        statusCode,
        stack: error.stack
    });

    res.status(statusCode).json({
        success: false,
        message,
        ...(process.env.NODE_ENV === "development" && {
            stack: error.stack
        })
    });
};

export default errorMiddleware;
