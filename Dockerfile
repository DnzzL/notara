# ============================================================
# notara — Nix-reproducible Docker build
# ============================================================
# Build:  docker build -t notara .
# Run:    docker run -p 3000:3000 -v notion-data:/data notara
# ============================================================

# --- Stage 1: Build with Nix-pinned toolchain ---
FROM oven/bun:1-alpine AS builder

WORKDIR /app

# Copy dependency manifests first (Docker layer cache)
COPY package.json bun.lock bunfig.toml ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/server/package.json ./apps/server/
COPY apps/web/package.json ./apps/web/
# The lockfile covers every workspace, so --frozen-lockfile needs all of their
# manifests present — even the ones this image doesn't build.
COPY apps/cli/package.json ./apps/cli/
COPY apps/desktop/package.json ./apps/desktop/

# --ignore-scripts is belt and braces: this repo has no postinstall and no
# trustedDependencies, so nothing should run anyway.
RUN bun install --frozen-lockfile --no-cache --ignore-scripts

# Copy source
# Every package tsconfig does `"extends": "../../tsconfig.base.json"`.
COPY tsconfig.base.json ./
COPY packages/shared/tsconfig.json ./packages/shared/
COPY packages/shared/src/ ./packages/shared/src/
COPY apps/server/tsconfig.json ./apps/server/
COPY apps/server/src/ ./apps/server/src/
COPY apps/server/migrations/ ./apps/server/migrations/
COPY apps/web/tsconfig.json ./apps/web/
COPY apps/web/vite.config.ts ./apps/web/
COPY apps/web/index.html ./apps/web/
COPY apps/web/src/ ./apps/web/src/
# Vite copies public/ into dist/ verbatim. Without it the build silently
# succeeds and ships a dist with no favicons, no PWA icons and no hero video.
COPY apps/web/public/ ./apps/web/public/

# Build all workspaces
RUN cd packages/shared && bun run build
RUN cd apps/server && bun run build
RUN cd apps/web && bun run build

# --- Stage 2: Minimal runtime ---
FROM oven/bun:1-alpine

WORKDIR /app

# Copy runtime node_modules from builder
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/shared/node_modules ./packages/shared/node_modules
COPY --from=builder /app/apps/server/node_modules ./apps/server/node_modules

# Copy built artifacts
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/apps/server/dist ./apps/server/dist
COPY --from=builder /app/apps/server/migrations ./apps/server/migrations
# Served by the server's `app/dist` static candidate (cwd /app).
COPY --from=builder /app/apps/web/dist ./app/dist

# Copy package.json files (workspace resolution at runtime)
COPY --from=builder /app/package.json ./
COPY --from=builder /app/packages/shared/package.json ./packages/shared/
COPY --from=builder /app/apps/server/package.json ./apps/server/

# Data volume for SQLite
RUN mkdir -p /data
ENV NODE_ENV=production
ENV DATA_DIR=/data

EXPOSE 3000

# Readiness: /health answers 200 only when the DB responds. bun is already in
# the image, so no curl/wget needed. start-period covers first-boot migrations.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD bun -e "const r=await fetch('http://127.0.0.1:'+(process.env.PORT??3000)+'/health');process.exit(r.ok?0:1)"

CMD ["bun", "run", "apps/server/dist/index.js"]
