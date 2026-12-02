
import "dotenv/config";

import app from "./app";
import connectDatabase from "./config/database";
import logger from "./utils/logger";

const PORT = Number(process.env.PORT) || 5000;

const startServer = async (): Promise<void> => {
    try {
        await connectDatabase();

        app.listen(PORT, () => {
            logger.info(`Server running on port ${PORT}`);
        });
    } catch (error) {
        logger.error("Server startup failed", { error });
        process.exit(1);
    }
};

void startServer();
