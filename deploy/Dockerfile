FROM node:22-bookworm-slim AS builder
WORKDIR /build
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund && npm cache clean --force
COPY deploy/build-dist.mjs deploy/precompress-static.mjs ./deploy/
COPY public ./public
COPY stars ./stars
RUN node deploy/build-dist.mjs --out /app/dist

FROM node:22-bookworm-slim
ARG COLLECTOR_HASH=unknown
LABEL org.nncm.collector-hash="${COLLECTOR_HASH}"
ENV NODE_ENV=production TZ=Asia/Shanghai
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends tzdata && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY analysis-control.mjs config-loader.mjs runtime.mjs collector.mjs server.mjs cosmos.mjs live-wall.mjs edge-cache.mjs jobs-worker.mjs bili-sync.mjs backfill-clip-bvid.mjs media-pipeline.mjs media-backfill.mjs exam-engine.mjs exam-beta.mjs qiaoqiao-pet.mjs qiaoqiao-week.mjs xiaowei-save.mjs liaoliao-guides.mjs kevin-contributors.mjs db.mjs jce.mjs migrate.mjs migrate-pg.mjs migrate-phase2.mjs migrate-phase3-partitions.mjs rollup.mjs spending.mjs config*.json lottery_catalog.json ./
COPY deploy/precompress-static.mjs ./
COPY --from=builder /app/dist/public ./public
COPY --from=builder /app/dist/stars ./stars
COPY --from=builder /app/dist/manifest.json ./dist-manifest.json
RUN node precompress-static.mjs /app/public/assets /app/stars
# 构建期自检：node:sqlite + FTS5 trigram + sharp 可用 + 时区生效
RUN node -e "const {DatabaseSync}=require('node:sqlite'); const d=new DatabaseSync(':memory:'); d.exec(\"CREATE VIRTUAL TABLE t USING fts5(c, tokenize='trigram')\"); console.log('sqlite+fts5 ok')" \
 && node -e "import('sharp').then(m => { console.log('sharp ok', m.default.versions.vips); })" \
 && test "$(node -e 'console.log(new Date().getTimezoneOffset())')" = "-480"
RUN mkdir -p /data /run/nncm-edge-cache && chown node:node /data /run/nncm-edge-cache
USER node
EXPOSE 3210
CMD ["node", "server.mjs"]
