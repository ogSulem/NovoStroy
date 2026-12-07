# syntax=docker/dockerfile:1.7

# ---- зависимости (кэшируются отдельно от исходников) ----
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# ---- сборка фронтенда ----
FROM node:22-alpine AS web
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

# ---- рантайм: сервер + собранный SPA ----
FROM node:22-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
RUN apk add --no-cache tini && addgroup -S app && adduser -S -G app app

# 1) сборка сервера: esbuild есть в dev-зависимостях (ставим в отдельный слой)
COPY --from=deps /app/node_modules ./node_modules
COPY package.json package-lock.json ./
COPY server ./server
COPY scripts ./scripts
RUN node scripts/build-server.mjs

# 2) рантайм-зависимости: серверу из npm нужен только pg (для Postgres),
#    ставим его в отдельный каталог, чтобы не тянуть React/three в образ
RUN rm -rf node_modules && mkdir -p /app/node_modules && \
    mkdir -p /tmp/pg && cd /tmp/pg && npm init -y >/dev/null 2>&1 && \
    npm install pg@8 --omit=dev --no-audit --no-fund --silent && \
    cp -r /tmp/pg/node_modules/. /app/node_modules/ && rm -rf /tmp/pg

COPY --from=web /app/dist ./dist
RUN mkdir -p /app/data && chown -R app:app /app
USER app
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=4s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "server-dist/index.mjs"]
