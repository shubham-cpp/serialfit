# The built app and the API in one container: `pnpm start`, without pnpm.
#   docker build -t serialfit .
#   docker run --rm -p 3000:3000 serialfit
# With error reports: docker build --build-arg VITE_SENTRY_DSN=<dsn> -t serialfit .

# The Node version of the Nix shell, pinned by digest (multi-arch index) like the images in CI.
FROM docker.io/library/node:24.22.3-slim@sha256:873f586f3794f52281bd039bf02c048a0be08fde619338f9941bad1eb6b34530 AS build
WORKDIR /app
RUN npm install --global pnpm@12.10.1
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
# Optional, and public: it ends up in the page's JavaScript.
ARG VITE_SENTRY_DSN=
RUN pnpm build
# Leave only what the server needs at run time.
RUN pnpm prune --prod

FROM docker.io/library/node:24.22.3-slim@sha256:873f586f3794f52281bd039bf02c048a0be08fde619338f9941bad1eb6b34530
# The same build argument: the server puts its host in the page's CSP.
ARG VITE_SENTRY_DSN=
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 VITE_SENTRY_DSN=$VITE_SENTRY_DSN
WORKDIR /app
COPY --from=build /app/package.json /app/vercel.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/server ./server
COPY --from=build /app/src/core ./src/core
COPY --from=build /app/dist ./dist
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
  CMD ["node", "-e", "fetch(`http://127.0.0.1:${process.env.PORT}/api/healthz`).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
# Node runs the TypeScript itself, and as the main process it gets the stop signal.
CMD ["node", "server/local.ts"]
