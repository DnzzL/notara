FROM oven/bun:1 AS builder
WORKDIR /app

COPY package.json tsconfig.base.json ./
COPY packages/shared/package.json ./packages/shared/
COPY packages/server/package.json ./packages/server/
COPY packages/app/package.json ./packages/app/
COPY packages/app-effectui/package.json ./packages/app-effectui/
COPY packages/electron/package.json ./packages/electron/
# The lockfile covers every workspace, so --frozen-lockfile needs all of their
# manifests present — even the ones this image doesn't build.
COPY packages/cli/package.json ./packages/cli/
COPY bun.lock ./

# `bun run apply-patches` below runs scripts/patch-msgpackr.sh. That script patches
# @effect/platform, which Effect 4 folded into `effect` (ADR-011), so on a fresh
# install it finds nothing — kept until it is retired along with the CI step.
COPY scripts/ ./scripts/

# --frozen-lockfile: a build must not resolve its own dependency versions; see the
# note in packages/server/Dockerfile for the outage a freed lockfile caused.
# --ignore-scripts: simple-git-hooks' postinstall registers git hooks and aborts
# without a .git dir in this context, and no dependency lifecycle script belongs in
# an image build. The deliberate patch step is re-run explicitly below.
RUN bun install --frozen-lockfile --ignore-scripts
RUN bun run apply-patches

COPY packages/shared/tsconfig.json ./packages/shared/
COPY packages/shared/src/ ./packages/shared/src/
RUN cd packages/shared && bun run build

COPY packages/app-effectui/tsconfig.json ./packages/app-effectui/
COPY packages/app-effectui/vite.config.ts ./packages/app-effectui/
COPY packages/app-effectui/index.html ./packages/app-effectui/
COPY packages/app-effectui/src/ ./packages/app-effectui/src/
# app-effectui imports sources and public/ from packages/app (package.json "imports").
COPY packages/app/src/ ./packages/app/src/
# Vite copies public/ into dist/ verbatim. Without it the build silently
# succeeds and nginx serves a root with no favicons, no PWA icons and no hero
# video — every miss swallowed by the SPA fallback as a 200.
COPY packages/app/public/ ./packages/app/public/
RUN cd packages/app-effectui && bun run build

FROM nginx:alpine
COPY --from=builder /app/packages/app-effectui/dist /usr/share/nginx/html
COPY packages/app/nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
