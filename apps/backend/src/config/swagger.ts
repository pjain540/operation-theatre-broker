
import swaggerJsdoc from "swagger-jsdoc";

const options: swaggerJsdoc.Options = {
    definition: {
        openapi: "3.0.0",
        info: {
            title: "Operating Theatre Slot Broker API",
            version: "1.0.0",
            description:
                "API documentation for the Operating Theatre Slot Broker"
        },
        servers: [
            {
                url: "http://localhost:5000",
                description: "Local development server"
            }
        ]
    },
    apis: ["./src/**/*.ts"]
};

const swaggerSpec = swaggerJsdoc(options);

export default swaggerSpec;
