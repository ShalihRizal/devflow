# Multi-stage Dockerfile for AIS (DevFlow Command Center) On-Premise Deployment
FROM node:22-alpine AS base
RUN apk add --no-cache libc6-compat openssl

FROM base AS deps
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci

FROM base AS prisma-cli
WORKDIR /prisma-cli
RUN npm install --no-save prisma@6.19.3

FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Switch Prisma schema to PostgreSQL for bare-metal Docker deployment
RUN cp prisma/schema.postgres.prisma prisma/schema.prisma
RUN npx prisma generate
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

RUN mkdir -p /app/public/uploads

COPY --from=builder /app/public ./public
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/node_modules/@prisma ./node_modules/@prisma
COPY --from=prisma-cli /prisma-cli /prisma-cli

EXPOSE 3000

CMD ["sh", "-c", "/prisma-cli/node_modules/.bin/prisma db push --skip-generate && node server.js"]
