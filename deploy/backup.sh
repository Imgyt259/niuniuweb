#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
if [ -f "$SCRIPT_DIR/.env" ]; then
  set -a
  # shellcheck disable=SC1091
  . "$SCRIPT_DIR/.env"
  set +a
fi

BACKUP_DIR="${BACKUP_DIR:-/opt/niuniu/backups}"
PG_CONTAINER="${PG_CONTAINER:-niuniu-postgres-1}"
PG_USER="${PG_USER:-niuniu}"
PG_DB="${PG_DB:-niuniu}"
MIN_FREE_MB="${MIN_FREE_MB:-2048}"
KEEP_DAYS="${BACKUP_KEEP_DAYS:-7}"
PREFIX="${1:-}"
STAMP="$(date +%Y%m%d-%H%M)"
if [ -n "$PREFIX" ]; then
  BASE="niuniu-${PREFIX}-${STAMP}"
else
  BASE="niuniu-${STAMP}"
fi
TMP_DUMP="$BACKUP_DIR/.${BASE}.dump.tmp"
OUT_DUMP="$BACKUP_DIR/${BASE}.dump"

mkdir -p "$BACKUP_DIR"

# 磁盘剩余空间保护：低于 MIN_FREE_MB（默认 2GB）直接中止，防止备份撑爆系统盘
FREE_MB="$(df -Pm "$BACKUP_DIR" | awk 'NR==2 {print $4}')"
if [ -n "$FREE_MB" ] && [ "$FREE_MB" -lt "$MIN_FREE_MB" ]; then
  echo "[backup] $(date '+%F %T') ERROR: low disk space (${FREE_MB}MB free < ${MIN_FREE_MB}MB), aborting backup" >&2
  exit 1
fi

cleanup_tmp() {
  rm -f "$TMP_DUMP"
}
trap cleanup_tmp EXIT

# 在容器内以低 CPU/IO 优先级执行 PostgreSQL 16 自定义格式在线热备（-Fc -Z 1），并设置锁等待超时
docker exec "$PG_CONTAINER" sh -eu -c '
  if command -v ionice >/dev/null 2>&1 && ionice -c 3 true 2>/dev/null; then
    exec nice -n 19 ionice -c 3 pg_dump -U "$1" -d "$2" -Fc -Z 1 --no-owner --no-acl --lock-wait-timeout=10000
  else
    exec nice -n 19 pg_dump -U "$1" -d "$2" -Fc -Z 1 --no-owner --no-acl --lock-wait-timeout=10000
  fi
' sh "$PG_USER" "$PG_DB" > "$TMP_DUMP"

# 通过容器内 pg_restore -Fc -l 校验自定义归档 TOC 完整性，避免写盘损坏文件
[ -s "$TMP_DUMP" ]
docker exec -i "$PG_CONTAINER" pg_restore -Fc -l < "$TMP_DUMP" >/dev/null
mv "$TMP_DUMP" "$OUT_DUMP"

# 清理超期备份（兼容历史 .db/.db.gz/.sql.gz 和新 .dump）
find "$BACKUP_DIR" -maxdepth 1 \( -name 'niuniu-*.db' -o -name 'niuniu-*.db.gz' -o -name 'niuniu-*.sql.gz' -o -name 'niuniu-*.dump' \) -type f -mtime +"$KEEP_DAYS" -delete

SIZE_H="$(ls -lh "$OUT_DUMP" | awk '{print $5}')"
echo "[backup] $(date '+%F %T') ok: $OUT_DUMP ($SIZE_H, free=${FREE_MB}MB)"
