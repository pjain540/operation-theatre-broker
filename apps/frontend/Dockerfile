FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/scheduling-rules/package.json packages/scheduling-rules/
COPY apps/frontend/package.json apps/frontend/
RUN npm ci --workspace=@ot-broker/scheduling-rules --workspace=@ot-broker/frontend
COPY packages/scheduling-rules packages/scheduling-rules
COPY apps/frontend apps/frontend
RUN npm run build -w apps/frontend

FROM nginx:1.27-alpine
COPY apps/frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/apps/frontend/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
