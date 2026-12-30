# Stage 1: Build TypeScript backend and generate 100k telemetry dataset
FROM node:20-bookworm-slim AS builder
WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
RUN npm ci

COPY tsconfig*.json ./
COPY prisma ./prisma
COPY scripts ./scripts
COPY src ./src

# Generate Prisma client, compile TypeScript, and build 100k telemetry CSV
RUN npx prisma generate
RUN npm run build
RUN npx tsx scripts/generate-telemetry.ts

# Stage 2: Production runtime image
FROM node:20-bookworm-slim AS runner
WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates curl \
  && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production

COPY package*.json ./
RUN npm ci --omit=dev

# Install tsx only for idempotent startup seeding
RUN npm install -g tsx

COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/data ./data

EXPOSE 4000

# Apply pending PostgreSQL migrations, ensure seed data exists, and start Fastify
CMD ["sh", "-c", "npx prisma migrate deploy && tsx prisma/seed.ts && node dist/server.js"]
