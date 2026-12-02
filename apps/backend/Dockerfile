FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/scheduling-rules/package.json packages/scheduling-rules/
COPY apps/backend/package.json apps/backend/
RUN npm ci --workspace=@ot-broker/scheduling-rules --workspace=@ot-broker/backend
COPY packages/scheduling-rules packages/scheduling-rules
COPY apps/backend apps/backend
RUN npm run build -w packages/scheduling-rules && npm run build -w apps/backend

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/scheduling-rules/package.json ./packages/scheduling-rules/
COPY --from=builder /app/packages/scheduling-rules/dist ./packages/scheduling-rules/dist
COPY --from=builder /app/apps/backend/package.json ./apps/backend/
COPY --from=builder /app/apps/backend/dist ./apps/backend/dist
EXPOSE 5000
CMD ["node", "apps/backend/dist/server.js"]
