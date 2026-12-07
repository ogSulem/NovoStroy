# ---- сборка фронтенда ----
FROM node:22-alpine AS web
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

# ---- рантайм: сервер + собранный SPA ----
FROM node:22-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
RUN apk add --no-cache tini && addgroup -S app && adduser -S -G app app
COPY package.json package-lock.json ./
# pg нужен только для Postgres — ставим отдельно, чтобы sqlite-режим не тянул лишнего
RUN npm ci --omit=dev --no-audit --no-fund || npm install --omit=dev --no-audit --no-fund
RUN npm install pg@8 --no-audit --no-fund --no-save
COPY server ./server
COPY scripts ./scripts
COPY --from=web /app/dist ./dist
RUN node scripts/build-server.mjs && mkdir -p /app/data && chown -R app:app /app
USER app
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=4s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "server-dist/index.mjs"]
