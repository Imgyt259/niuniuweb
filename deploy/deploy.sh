#!/usr/bin/env bash
# Application updates only. The existing database is never rebuilt or restarted.
set -euo pipefail
cd "$(dirname "$0")"

fail() { echo "[deploy] $*" >&2; exit 1; }
mode=release
if [[ ${1:-} == --rollback ]]; then mode=rollback; shift; fi
[[ $# == 1 && $1 =~ ^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,127}$ ]] ||
  fail 'usage: bash deploy.sh [--rollback] TAG'
[[ -f .env ]] || fail 'missing deploy/.env'
if [[ $mode == release ]]; then
  data_dir=$(sed -nE 's/^[[:space:]]*(export[[:space:]]+)?DATA_DIR[[:space:]]*=[[:space:]]*//p' .env | tail -n 1 | tr -d '\r')
  data_dir=${data_dir#\"}; data_dir=${data_dir%\"}
  data_dir=${data_dir#\'}; data_dir=${data_dir%\'}
  cfg_file=''
  if [[ -n $data_dir && -f "$data_dir/config.json" ]]; then
    cfg_file="$data_dir/config.json"
  elif [[ -f ../config.json ]]; then
    cfg_file='../config.json'
  fi
  [[ -n $cfg_file && -s $cfg_file ]] || fail 'missing production config.json (expected ${DATA_DIR}/config.json or ../config.json)'
  if ! grep -q '"rooms"' "$cfg_file" || ! grep -q '"room"' "$cfg_file" || grep -q '示例主播' "$cfg_file"; then
    fail "invalid or example production config: $cfg_file"
  fi
fi
export TAG="$1"
image="niuniu-data-board:$TAG"
compose() { docker compose "$@"; }

# Never rebuild an existing tag, even when the rollback switch was omitted.
if docker image inspect "$image" >/dev/null 2>&1; then
  [[ $mode == rollback ]] || fail 'tag exists; use a new tag or --rollback'
else
  [[ $mode == release ]] || fail "missing local image $image"
  compose build --pull api
fi
target=$(docker image inspect -f '{{.Id}}' "$image")
[[ $target == sha256:* ]] || fail 'invalid target image'
echo "[deploy] $mode $image ($target)"

# The proxy serves files directly. Extract them from the same immutable image
# into a versioned directory outside src, so syncing source cannot replace them.
mkdir -p ../../releases
snapshot=$(mktemp -d "../../releases/$TAG.XXXXXXXX")
export NNCM_STATIC_ROOT="$snapshot"
container=''
cleanup() {
  if [[ -n $container ]]; then docker rm -v "$container" >/dev/null || true; fi
}
trap cleanup EXIT
container=$(docker create --network none "$target")
mkdir -p "$snapshot/public/assets" "$snapshot/stars"
docker cp "$container:/app/public/assets/." "$snapshot/public/assets/"
docker cp "$container:/app/stars/." "$snapshot/stars/"
docker rm -v "$container" >/dev/null
container=''
[[ -s $snapshot/public/assets/app.js && -n $(ls -A "$snapshot/stars") ]] || fail 'incomplete static snapshot'
compose config --quiet

# Stage settings atomically. Leave the previous .env in place on any failure.
settings=$(mktemp .env.release.XXXXXXXX)
trap 'rm -f -- "$settings"' EXIT
sed -E '/^[[:space:]]*(export[[:space:]]+)?(TAG|NNCM_STATIC_ROOT)[[:space:]]*=/d' .env > "$settings"
printf '\nTAG=%s\nNNCM_STATIC_ROOT=%s\n' "$TAG" "$snapshot" >> "$settings"
check_container() {
  local state
  state=$(docker inspect -f '{{.Image}} {{.State.Status}} {{.RestartCount}} {{.State.Health.Status}}' "$1")
  case "$state" in
    "$target running 0 healthy") return 0 ;;
    "$target running 0 starting") return 1 ;;
    *) fail "unexpected container state $state" ;;
  esac
}
# Recreate and verify collector before touching api + caddy so api never serves
# new ?v= HTML while caddy is waiting on collector and still mounted on old assets.
compose up -d --no-deps --no-build --pull never --force-recreate collector
collector=$(compose ps -q collector)
[[ -n $collector ]] || fail 'collector container missing'
started=$(docker inspect -f '{{.State.StartedAt}}' "$collector")
deadline=$((SECONDS+150))
until check_container "$collector"; do
  (( SECONDS < deadline )) || fail 'collector startup timed out; api and caddy unchanged'
  sleep 3
done
compose up -d --no-deps --no-build --pull never --force-recreate api
api=$(compose ps -q api)
[[ -n $api ]] || fail 'API container missing'
deadline=$((SECONDS+90))
until check_container "$api"; do
  (( SECONDS < deadline )) || fail 'API startup timed out; caddy unchanged, inspect collector and roll back'
  sleep 3
done
# Switch caddy immediately once api is healthy to eliminate the immutable cache skew window.
compose up -d --no-deps --no-build --pull never caddy
proxy=$(compose ps -q caddy)
[[ -n $proxy && $(docker inspect -f '{{.State.Status}}' "$proxy") == running ]] || fail 'proxy not running'
deadline=$((SECONDS+150))
first=0
ready=0
while (( SECONDS < deadline )); do
  if check_container "$api" && check_container "$collector"; then
    if result=$(docker exec -i "$api" node --input-type=module - "$started" "$first" < check-release.mjs); then
      case "$result" in
        ready) ready=1; break ;;
        heartbeat:*) first=${result#heartbeat:} ;;
        *) echo "[deploy] waiting: $result" ;;
      esac
    fi
  fi
  sleep 3
done
((ready)) || fail 'readiness timed out; inspect api, collector, and caddy, then explicitly roll back'
check_container "$api" && check_container "$collector" || fail 'application not healthy'
mv -f -- "$settings" .env
trap - EXIT
keep_releases=${KEEP_RELEASES:-5}
active_base=$(basename "$snapshot")
if [[ $keep_releases =~ ^[0-9]+$ ]] && (( keep_releases >= 1 )) && [[ -d ../../releases ]]; then
  ls -1dt ../../releases/* 2>/dev/null | tail -n +$((keep_releases + 1)) | while IFS= read -r old_rel; do
    if [[ -n $old_rel && -d $old_rel && $(basename "$old_rel") != "$active_base" ]]; then
      rm -rf -- "$old_rel" || true
    fi
  done
fi
echo "[deploy] verified $mode $image"
