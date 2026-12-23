# syntax=docker/dockerfile:1
FROM node:22-slim AS build
WORKDIR /repo
COPY --parents package*.json apps/*/package.json packages/*/package.json infra/package.json ./
RUN npm ci
COPY tsconfig.base.json ./
COPY packages packages
COPY apps/api apps/api
RUN npm run build -w apps/api

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /repo/apps/api/dist ./
USER node
EXPOSE 3000
CMD ["node", "server.cjs"]
