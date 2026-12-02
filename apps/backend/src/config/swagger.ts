import swaggerJsdoc from "swagger-jsdoc";

const options: swaggerJsdoc.Options = {
    definition: {
        openapi: "3.0.0",
        info: {
            title: "Operating Theatre Slot Broker API",
            version: "1.0.0",
            description:
                "Atomic multi-resource hospital theatre scheduling, priority preemption, soft holds, and tamper-evident audit ledger API."
        },
        servers: [
            {
                url: "/",
                description: "Current server"
            },
            {
                url: "http://localhost:5000",
                description: "Local development server"
            }
        ],
        components: {
            securitySchemes: {
                bearerAuth: {
                    type: "http",
                    scheme: "bearer",
                    bearerFormat: "JWT"
                }
            }
        },
        security: [{ bearerAuth: [] }]
    },
    apis: ["./src/**/*.ts", "./dist/**/*.js"]
};

const swaggerSpec = swaggerJsdoc(options);

export default swaggerSpec;
