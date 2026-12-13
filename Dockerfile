# syntax=docker/dockerfile:1
#
# Targets: `runtime` (default, the app) and `migrate` (one-shot migrations).
# Base is node:26-slim (Debian, glibc) rather than alpine: native modules that
# arrive later (@node-rs/argon2) ship glibc builds for arm64 and amd64 without
# a toolchain. Multi-arch: build with --platform linux/arm64 (the VM) or amd64.
# Node 26 no longer bundles corepack, so pnpm is installed from npm at the
# version pinned in package.json packageManager (keep PNPM_VERSION equal).
# strictDepBuilds=false: pnpm exits 1 over unapproved esbuild build scripts; none are needed.

ARG NODE_VERSION=26
ARG PNPM_VERSION=12.18.0

FROM node:${NODE_VERSION}-slim AS base
ARG PNPM_VERSION
RUN npm install -g pnpm@${PNPM_VERSION}
WORKDIR /app

# ---- all dependencies, for the build
FROM base AS deps
COPY package.json pnpm-lock.yaml .npmrc ./
RUN pnpm install --frozen-lockfile --config.strictDepBuilds=false

# ---- production dependencies only, for the migrate target
FROM base AS proddeps
COPY package.json pnpm-lock.yaml .npmrc ./
RUN pnpm install --frozen-lockfile --prod --config.strictDepBuilds=false

# ---- source tree; public/ and drizzle/ may not exist yet, so make sure they do
FROM base AS source
COPY . .
RUN mkdir -p public drizzle

# ---- build
FROM source AS build
ARG GIT_SHA=dev
ENV NEXT_TELEMETRY_DISABLED=1 GIT_SHA=${GIT_SHA}
COPY --from=deps /app/node_modules ./node_modules
RUN pnpm build

# ---- migrate: node scripts/migrate.mjs (drizzle-orm + postgres from prod deps)
FROM node:${NODE_VERSION}-slim AS migrate
ENV NODE_ENV=production
WORKDIR /app
COPY --from=proddeps /app/node_modules ./node_modules
COPY package.json ./
COPY scripts/migrate.mjs ./scripts/migrate.mjs
COPY --from=source /app/drizzle ./drizzle
USER node
CMD ["node", "scripts/migrate.mjs"]

# ---- runtime (default target)
FROM node:${NODE_VERSION}-slim AS runtime
ARG GIT_SHA=dev
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    GIT_SHA=${GIT_SHA}
WORKDIR /app
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "server.js"]
