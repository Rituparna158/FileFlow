# syntax=docker/dockerfile:1
FROM node:22-slim AS build
WORKDIR /repo
COPY --parents package*.json apps/*/package.json packages/*/package.json infra/package.json ./
RUN npm ci
COPY tsconfig.base.json ./
COPY packages packages
COPY apps/worker apps/worker
RUN npm run build -w apps/worker
# sharp is a native library, so it is installed next to the bundle instead of inside it.
RUN npm install --prefix /runtime "sharp@$(node -p "require('./node_modules/sharp/package.json').version")"

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /runtime/node_modules ./node_modules
COPY --from=build /repo/apps/worker/dist ./
USER node
CMD ["node", "main.cjs"]
