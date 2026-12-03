import express, { Express } from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import mongoose from "mongoose";

import logger from "./utils/logger";
import errorMiddleware from "./middleware/error.middleware";
import swaggerUi from "swagger-ui-express";
import swaggerSpec from "./config/swagger";

import authRoutes from "./modules/auth/auth.routes";
import resourceRoutes from "./modules/resources/resource.routes";
import bookingRoutes from "./modules/bookings/booking.routes";
import holdRoutes from "./modules/holds/hold.routes";
import auditRoutes from "./modules/audit/audit.routes";
import notificationRoutes from "./modules/notifications/notification.routes";
import permissionRoutes from "./modules/permissions/permission.routes";

const app: Express = express();

// Security middleware
app.use(helmet());
app.use(cors());

// Request parsing
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// HTTP request logging
app.use(
    morgan("combined", {
        stream: {
            write: (message: string) => {
                logger.http(message.trim());
            }
        }
    })
);

// Health check API
/**
 * @swagger
 * /api/v1/health:
 *   get:
 *     summary: Check API and database health
 *     tags: [Health]
 *     responses:
 *       200:
 *         description: API and database are healthy
 *       503:
 *         description: Database is disconnected
 */
app.get("/api/v1/health", (_req, res) => {
    const databaseConnected = mongoose.connection.readyState === 1;

    res.status(databaseConnected ? 200 : 503).json({
        success: databaseConnected,
        message: "Operating Theatre Broker API is running",
        database: databaseConnected ? "connected" : "disconnected",
        timestamp: new Date().toISOString()
    });
});

app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));

app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/resources", resourceRoutes);
app.use("/api/v1/bookings", bookingRoutes);
app.use("/api/v1/holds", holdRoutes);
app.use("/api/v1/audit", auditRoutes);
app.use("/api/v1/events", notificationRoutes);
app.use("/api/v1/permissions", permissionRoutes);

app.use(errorMiddleware);

export default app;
