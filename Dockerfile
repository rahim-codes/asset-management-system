# One file for both images: "api" (also used for migrations and backup) and "web".
FROM node:24-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && npm install -g pnpm@10.34.10

FROM base AS build
WORKDIR /repo
# The packages are downloaded again only when one of these files changes.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/messages/package.json packages/messages/
COPY packages/shared/package.json packages/shared/
COPY tools/dev-db/package.json tools/dev-db/
RUN pnpm install --frozen-lockfile
COPY . .
# Written into the QR codes and the page addresses, so a new domain needs a new build.
ARG PUBLIC_URL
ENV NEXT_PUBLIC_WEB_URL=$PUBLIC_URL API_URL=http://api:4000 NEXT_TELEMETRY_DISABLED=1
# "prisma version" fetches the migration program now: the running container has no internet for it.
RUN pnpm build \
  && pnpm --filter @ams/api deploy --prod --legacy /out/api \
  && (cd /out/api && node node_modules/prisma/build/index.js version) \
  && pnpm --filter @ams/web deploy --prod --legacy /out/web \
  && rm -rf apps/web/.next/cache && cp -r apps/web/.next /out/web/.next

FROM base AS api
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /out/api ./
# New volumes take over this owner, so the app can write without being root.
RUN mkdir -p /data/storage /data/backups && chown -R node:node /data
USER node
EXPOSE 4000
CMD ["node", "dist/main.js"]

FROM base AS web
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
COPY --from=build --chown=node:node /out/web ./
USER node
EXPOSE 3000
CMD ["node", "node_modules/next/dist/bin/next", "start", "--port", "3000"]
