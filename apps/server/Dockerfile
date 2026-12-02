FROM oven/bun:1 AS builder
WORKDIR /app

COPY package.json tsconfig.base.json ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/server/package.json ./apps/server/
COPY apps/web/package.json ./apps/web/
COPY apps/desktop/package.json ./apps/desktop/
# The lockfile covers every workspace, so --frozen-lockfile needs all of their
# manifests present — even the ones this image doesn't build.
COPY apps/cli/package.json ./apps/cli/
COPY bun.lock ./

# Install deps
# --frozen-lockfile: never let a build resolve its own dependency versions. Deleting
# the lockfile re-resolved @effect/platform-node-shared 4.0.0 -> 4.0.5, which imports
# `make` from effect/Path, an export missing from the effect@4.0.0 this repo pins —
# the server then died at module load and nginx served 502 on every /api/*.
# --ignore-scripts: simple-git-hooks' postinstall registers git hooks and aborts
# without a .git dir in this context, and no dependency lifecycle script belongs in
# an image build.
RUN bun install --frozen-lockfile --ignore-scripts

COPY packages/shared/tsconfig.json ./packages/shared/
COPY packages/shared/src/ ./packages/shared/src/
RUN cd packages/shared && bun run build

COPY apps/server/tsconfig.json ./apps/server/
COPY apps/server/src/ ./apps/server/src/
COPY apps/server/migrations/ ./apps/server/migrations/
RUN cd apps/server && bun run build

FROM oven/bun:1-slim
WORKDIR /app

# Copy package manifests
COPY package.json tsconfig.base.json ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/server/package.json ./apps/server/

# Copy built artifacts
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/apps/server/dist ./apps/server/dist
COPY --from=builder /app/apps/server/migrations ./apps/server/migrations

# Copy node_modules with all symlinks preserved
COPY --from=builder --link /app/node_modules ./node_modules
COPY --from=builder --link /app/packages/shared/node_modules ./packages/shared/node_modules
COPY --from=builder --link /app/apps/server/node_modules ./apps/server/node_modules

# Remove electron
RUN rm -rf node_modules/electron node_modules/.bun/electron* apps/*/node_modules/electron packages/*/node_modules/electron 2>/dev/null || true

ENV DATA_DIR=/data
RUN mkdir -p /data

EXPOSE 3000
CMD ["bun", "apps/server/dist/index.js"]
