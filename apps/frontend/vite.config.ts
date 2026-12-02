import path from "path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
    plugins: [react()],
    resolve: {
        alias: {
            "@ot-broker/scheduling-rules": path.resolve(
                __dirname,
                "../../packages/scheduling-rules/src/index.ts"
            )
        }
    },
    server: {
        port: 5173,
        proxy: {
            "/api": {
                target: "http://localhost:5000",
                changeOrigin: true
            }
        }
    }
});
