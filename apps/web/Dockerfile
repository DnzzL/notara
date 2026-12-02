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

# --frozen-lockfile: a build must not resolve its own dependency versions; see the
# note in apps/server/Dockerfile for the outage a freed lockfile caused.
# --ignore-scripts: simple-git-hooks' postinstall registers git hooks and aborts
# without a .git dir in this context, and no dependency lifecycle script belongs in
# an image build.
RUN bun install --frozen-lockfile --ignore-scripts

COPY packages/shared/tsconfig.json ./packages/shared/
COPY packages/shared/src/ ./packages/shared/src/
RUN cd packages/shared && bun run build

COPY apps/web/tsconfig.json ./apps/web/
COPY apps/web/vite.config.ts ./apps/web/
COPY apps/web/index.html ./apps/web/
COPY apps/web/src/ ./apps/web/src/
# Vite copies public/ into dist/ verbatim. Without it the build silently
# succeeds and nginx serves a root with no favicons, no PWA icons and no hero
# video — every miss swallowed by the SPA fallback as a 200.
COPY apps/web/public/ ./apps/web/public/
RUN cd apps/web && bun run build

FROM nginx:alpine
COPY --from=builder /app/apps/web/dist /usr/share/nginx/html
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
