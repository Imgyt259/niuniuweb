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

collector_files=(
  ../collector.mjs
  ../db.mjs
  ../jce.mjs
  ../rollup.mjs
  ../runtime.mjs
  ../config-loader.mjs
  ../package-lock.json
)
compute_collector_hash() {
  local f
  for f in "${collector_files[@]}"; do
    [[ -f $f ]] || return 1
  done
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "${collector_files[@]}" | sha256sum | awk '{print $1}'
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "${collector_files[@]}" | shasum -a 256 | awk '{print $1}'
  else
    node -e "const fs=require('node:fs'),c=require('node:crypto');const h=c.createHash('sha256');for(const f of process.argv.slice(1)){h.update(f+'\0');h.update(fs.readFileSync(f));}console.log(h.digest('hex'));" "${collector_files[@]}"
  fi
}

flip_current_link() {
  local rel_dir=$1 target_name=$2 tmp_link
  tmp_link="$rel_dir/.current.tmp.$$"
  rm -rf -- "$tmp_link"
  ln -s "$target_name" "$tmp_link"
  if [[ -L $tmp_link && ( ! -e "$rel_dir/current" || -L "$rel_dir/current" ) ]]; then
    mv -Tf "$tmp_link" "$rel_dir/current"
  else
    rm -rf -- "$rel_dir/current"
    mv -T "$tmp_link" "$rel_dir/current"
  fi
}

caddy_has_releases_mount() {
  local cid=$1 mounts
  mounts=$(docker inspect -f '{{range .Mounts}}{{.Destination}} {{end}}' "$cid" 2>/dev/null || true)
  [[ " $mounts " == *" /srv/releases "* && " $mounts " == *" /run/nncm-edge-cache "* ]]
}

caddy_caddyfile_matches() {
  local cid=$1 host_inode ctr_inode
  [[ -f ./Caddyfile ]] || return 0
  host_inode=$(stat -c '%i' ./Caddyfile 2>/dev/null || stat -f '%i' ./Caddyfile 2>/dev/null || true)
  [[ -n $host_inode ]] || return 1
  ctr_inode=$(docker exec "$cid" stat -c '%i' /etc/caddy/Caddyfile 2>/dev/null || true)
  [[ -n $ctr_inode && $host_inode == "$ctr_inode" ]]
}

# Never rebuild an existing tag, even when the rollback switch was omitted.
if docker image inspect "$image" >/dev/null 2>&1; then
  [[ $mode == rollback ]] || fail 'tag exists; use a new tag or --rollback'
else
  [[ $mode == release ]] || fail "missing local image $image"
  if computed_hash=$(compute_collector_hash 2>/dev/null); then
    export COLLECTOR_HASH="$computed_hash"
  else
    export COLLECTOR_HASH="${COLLECTOR_HASH:-unknown}"
  fi
  compose build --pull api
fi
target=$(docker image inspect -f '{{.Id}}' "$image")
[[ $target == sha256:* ]] || fail 'invalid target image'
target_collector_hash=$(docker image inspect -f '{{index .Config.Labels "org.nncm.collector-hash"}}' "$target" 2>/dev/null || true)
echo "[deploy] $mode $image ($target)"

# The proxy serves files directly. Extract them from the same immutable image
# into a versioned directory outside src, so syncing source cannot replace them.
mkdir -p ../../releases
releases_dir=$(cd ../../releases && pwd)
snapshot=$(mktemp -d "../../releases/$TAG.XXXXXXXX")
active_base=$(basename "$snapshot")
export NNCM_RELEASES_DIR="$releases_dir"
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
sed -E '/^[[:space:]]*(export[[:space:]]+)?(TAG|NNCM_STATIC_ROOT|NNCM_RELEASES_DIR)[[:space:]]*=/d' .env > "$settings"
printf '\nTAG=%s\nNNCM_STATIC_ROOT=%s\nNNCM_RELEASES_DIR=%s\n' "$TAG" "$snapshot" "$releases_dir" >> "$settings"
check_container() {
  local cid=$1 expected_img=${2:-$target} state
  state=$(docker inspect -f '{{.Image}} {{.State.Status}} {{.RestartCount}} {{.State.Health.Status}}' "$cid")
  case "$state" in
    "$expected_img running 0 healthy") return 0 ;;
    "$expected_img running 0 starting") return 1 ;;
    *) fail "unexpected container state $state" ;;
  esac
}

# Skip collector restart when the running collector already matches the target
# collector runtime hash and is healthy (override with NNCM_FORCE_COLLECTOR_RESTART=1).
collector_recreated=1
collector=''
collector_image="$target"
existing_collector=$(compose ps -q collector || true)
if [[ ${NNCM_FORCE_COLLECTOR_RESTART:-0} != 1 && -n $existing_collector && -n $target_collector_hash && $target_collector_hash != "<no value>" && $target_collector_hash != "unknown" ]]; then
  running_collector_state=$(docker inspect -f '{{.State.Status}} {{.State.Health.Status}}' "$existing_collector" 2>/dev/null || true)
  running_collector_hash=$(docker inspect -f '{{index .Config.Labels "org.nncm.collector-hash"}}' "$existing_collector" 2>/dev/null || true)
  if [[ $running_collector_state == "running healthy" && $running_collector_hash == "$target_collector_hash" ]]; then
    collector_recreated=0
    collector="$existing_collector"
    collector_image=$(docker inspect -f '{{.Image}}' "$collector")
    started=$(docker inspect -f '{{.State.StartedAt}}' "$collector")
    echo "[deploy] collector hash unchanged ($target_collector_hash) and healthy; skipping restart"
  fi
fi

# Recreate and verify collector before touching api + caddy when collector changed.
if (( collector_recreated )); then
  compose up -d --no-deps --no-build --pull never --force-recreate collector
  collector=$(compose ps -q collector)
  [[ -n $collector ]] || fail 'collector container missing'
  collector_image="$target"
  started=$(docker inspect -f '{{.State.StartedAt}}' "$collector")
  deadline=$((SECONDS+150))
  until check_container "$collector" "$collector_image"; do
    (( SECONDS < deadline )) || fail 'collector startup timed out; api and caddy unchanged'
    sleep 3
  done
fi

compose up -d --no-deps --no-build --pull never --force-recreate api
api=$(compose ps -q api)
[[ -n $api ]] || fail 'API container missing'
deadline=$((SECONDS+90))
until check_container "$api" "$target"; do
  (( SECONDS < deadline )) || fail 'API startup timed out; caddy unchanged, inspect collector and roll back'
  sleep 3
done

# Switch static snapshot immediately once api is healthy to eliminate immutable cache skew.
# Prefer atomic symlink flip + in-place caddy reload to drop 0 active H2/H3 connections.
flip_current_link "$releases_dir" "$active_base"
proxy=$(compose ps -q caddy || true)
caddy_reloaded=0
caddy_inode_drifted=0
if [[ ${NNCM_FORCE_CADDY_RECREATE:-0} != 1 && -n $proxy && $(docker inspect -f '{{.State.Status}}' "$proxy" 2>/dev/null || true) == running ]] && caddy_has_releases_mount "$proxy"; then
  if caddy_caddyfile_matches "$proxy"; then
    if compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile; then
      caddy_reloaded=1
      echo "[deploy] reloaded caddy in-place (0 dropped connections)"
    fi
  else
    caddy_inode_drifted=1
    echo "[deploy] Caddyfile inode changed on host; recreating caddy to rebind"
  fi
fi
if (( ! caddy_reloaded )); then
  if (( caddy_inode_drifted )); then
    compose up -d --no-deps --no-build --pull never --force-recreate caddy
  else
    compose up -d --no-deps --no-build --pull never caddy
  fi
  proxy=$(compose ps -q caddy)
fi
[[ -n $proxy && $(docker inspect -f '{{.State.Status}}' "$proxy") == running ]] || fail 'proxy not running'

# Recreate isolated jobs worker alongside api (media derivatives + bili-sync).
compose up -d --no-deps --no-build --pull never --force-recreate jobs
jobs=$(compose ps -q jobs)
[[ -n $jobs && $(docker inspect -f '{{.State.Status}}' "$jobs") == running ]] || fail 'jobs container not running'

deadline=$((SECONDS+150))
first=0
ready=0
while (( SECONDS < deadline )); do
  if check_container "$api" "$target" && check_container "$collector" "$collector_image"; then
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
check_container "$api" "$target" && check_container "$collector" "$collector_image" || fail 'application not healthy'
[[ $(docker inspect -f '{{.State.Status}}' "$jobs") == running ]] || fail 'jobs container not running'
mv -f -- "$settings" .env
trap - EXIT
keep_releases=${KEEP_RELEASES:-5}
if [[ $keep_releases =~ ^[0-9]+$ ]] && (( keep_releases >= 1 )) && [[ -d ../../releases ]]; then
  kept=0
  while IFS= read -r old_rel; do
    rel_base=$(basename "$old_rel")
    if [[ -z $old_rel || ! -d $old_rel || -L $old_rel || $rel_base == "current" ]]; then
      continue
    fi
    kept=$((kept + 1))
    if (( kept > keep_releases )) && [[ $rel_base != "$active_base" ]]; then
      rm -rf -- "$old_rel" || true
    fi
  done < <(ls -1dt ../../releases/* 2>/dev/null || true)
fi
echo "[deploy] verified $mode $image"
