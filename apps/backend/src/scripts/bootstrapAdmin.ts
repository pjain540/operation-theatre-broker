
import "dotenv/config";

import mongoose from "mongoose";
import connectDatabase from "../config/database";
import User from "../modules/users/models/User.model";
import logger from "../utils/logger";

const bootstrapAdmin = async (): Promise<void> => {
    try {
        const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();

        if (!adminEmail) {
            throw new Error("ADMIN_EMAIL is missing from environment");
        }

        await connectDatabase();

        const user = await User.findOne({ email: adminEmail });

        if (!user) {
            throw new Error(
                `No registered user found for ${adminEmail}`
            );
        }

        if (user.isAdmin) {
            logger.info("User is already an admin", {
                userId: user._id.toString()
            });
            return;
        }

        user.isAdmin = true;
        await user.save();

        logger.info("Admin access granted", {
            userId: user._id.toString()
        });

        console.log("Admin bootstrap completed successfully");
    } catch (error) {
        console.error("Admin bootstrap failed:");

        if (error instanceof Error) {
            console.error("Message:", error.message);
            console.error("Stack:", error.stack);
        } else {
            console.error(error);
        }

        logger.error("Admin bootstrap failed", {
            errorMessage: error instanceof Error
                ? error.message
                : String(error)
        });

        throw error;
    } finally {
        await mongoose.disconnect();
    }
};

void bootstrapAdmin().catch(() => {
    process.exitCode = 1;
});
