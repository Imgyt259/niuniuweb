FROM node:22-bookworm-slim
ENV NODE_ENV=production TZ=Asia/Shanghai
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends tzdata && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY analysis-control.mjs runtime.mjs collector.mjs server.mjs cosmos.mjs exam-engine.mjs exam-bank.json qiaoqiao-pet.mjs qiaoqiao-week.mjs db.mjs jce.mjs migrate.mjs migrate-pg.mjs rollup.mjs spending.mjs config*.json lottery_catalog.json ./
COPY public ./public
COPY stars ./stars
# 构建期自检：node:sqlite + FTS5 trigram 可用 + 时区生效
RUN node -e "const {DatabaseSync}=require('node:sqlite'); const d=new DatabaseSync(':memory:'); d.exec(\"CREATE VIRTUAL TABLE t USING fts5(c, tokenize='trigram')\"); console.log('sqlite+fts5 ok')" \
 && test "$(node -e 'console.log(new Date().getTimezoneOffset())')" = "-480"
RUN mkdir -p /data && chown node:node /data
USER node
EXPOSE 3210
CMD ["node", "server.mjs"]
