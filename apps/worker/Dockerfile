FROM node:22-alpine AS build
WORKDIR /app

COPY package*.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/worker/package.json apps/worker/package.json
COPY packages/shared-types/package.json packages/shared-types/package.json
COPY packages/common/package.json packages/common/package.json
COPY packages/audit-core/package.json packages/audit-core/package.json
COPY packages/auth-core/package.json packages/auth-core/package.json
COPY packages/qr-core/package.json packages/qr-core/package.json
RUN npm ci

COPY . .
RUN npm run prisma:generate
RUN npm run build

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production

COPY --from=build /app/package*.json ./
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/apps/worker/dist apps/worker/dist
COPY --from=build /app/packages packages
COPY --from=build /app/prisma prisma

CMD ["node", "apps/worker/dist/main.js"]
