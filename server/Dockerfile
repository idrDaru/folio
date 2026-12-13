FROM node:24.11.1-slim as base

# --------------------------------------

FROM base AS builder

WORKDIR /app

COPY prisma.config.ts .
COPY nest-cli.json .
COPY tsconfig*.json .
COPY prisma prisma

COPY package*.json .
RUN npm ci && npm cache clean --force

COPY prisma prisma
RUN npx prisma generate

COPY src src
RUN npm run build

RUN npm prune --omit=dev && npm cache clean --force

FROM base AS final

WORKDIR /app

COPY --from=builder /app/prisma.config.ts prisma.config.ts
COPY --from=builder /app/prisma prisma
COPY --from=builder /app/node_modules node_modules
COPY --from=builder /app/dist dist

EXPOSE 3000
CMD [ "node", "dist/src/main.js" ]