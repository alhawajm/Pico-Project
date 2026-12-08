FROM node:22-bookworm-slim
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates openssl tini \
    && rm -rf /var/lib/apt/lists/* \
    && corepack enable && corepack prepare pnpm@9.15.5 --activate
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY patches ./patches
COPY packages ./packages
COPY apps ./apps
COPY infra ./infra
COPY showcase-media ./showcase-media
RUN pnpm install --frozen-lockfile && pnpm --filter @wathiqa/api db:generate
ARG APP_NAME
ARG API_BASE_URL
ARG NEXT_PUBLIC_API_BASE_URL
ARG NEXT_PUBLIC_WEB_BASE_URL
ARG NEXT_PUBLIC_MUSEUM_BASE_URL
ARG SHOWCASE_ADMIN_URL
ENV APP_NAME=$APP_NAME \
    API_BASE_URL=$API_BASE_URL \
    NEXT_PUBLIC_API_BASE_URL=$NEXT_PUBLIC_API_BASE_URL \
    NEXT_PUBLIC_WEB_BASE_URL=$NEXT_PUBLIC_WEB_BASE_URL \
    NEXT_PUBLIC_MUSEUM_BASE_URL=$NEXT_PUBLIC_MUSEUM_BASE_URL \
    SHOWCASE_ADMIN_URL=$SHOWCASE_ADMIN_URL \
    SHOWCASE_ENABLED=1
RUN if [ "$APP_NAME" = api ]; then \
      apt-get update && apt-get install -y --no-install-recommends clamav clamav-freshclam \
      && rm -rf /var/lib/apt/lists/* && freshclam --stdout; \
    else pnpm --filter "@wathiqa/$APP_NAME" build; fi
ENV NODE_ENV=production
ENTRYPOINT ["/usr/bin/tini", "--", "/bin/sh", "/app/infra/railway/until-sunday.sh"]
CMD ["sh", "-c", "if [ \"$APP_NAME\" = api ]; then exec sh /app/infra/railway/start-api.sh; else exec corepack pnpm --filter @wathiqa/$APP_NAME start; fi"]
