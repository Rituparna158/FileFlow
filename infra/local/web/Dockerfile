# syntax=docker/dockerfile:1
FROM node:22-slim AS build
WORKDIR /repo
COPY --parents package*.json apps/*/package.json packages/*/package.json infra/package.json ./
RUN npm ci
COPY tsconfig.base.json ./
COPY packages packages
COPY apps/web apps/web
RUN npm run build -w apps/web

FROM nginx:1.29-alpine
COPY infra/local/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
