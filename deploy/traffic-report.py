#!/usr/bin/env python3
"""
NNCM Phase 0 Read-Only Traffic Baseline & Observability Report Tool.
Reads Caddy rotated JSON access logs (active + .gz), verifies PII redaction,
and reconciles logged bytes against host ens4 / Docker container counters and Postgres UV.
"""
import argparse
import datetime
import glob
import gzip
import json
import os
import re
import subprocess
import sys
from collections import Counter, defaultdict
from urllib.parse import urlparse

DEFAULT_LOG_DIR = "/opt/niuniu/caddy/data/logs"
DEFAULT_MARKER = "/opt/niuniu/caddy/data/logs/phase0_baseline_start.json"

BOT_KEYWORDS = (
    "bot", "spider", "crawl", "curl", "wget", "python", "go-http",
    "scrapy", "headless", "playwright", "selenium", "ahrefs", "semrush",
    "bytespider", "gpt", "claude", "zgrab", "censys", "shodan", "probe", "scan",
)

SENSITIVE_HEADER_KEYS = {"cookie", "authorization", "proxy-authorization", "x-api-key", "x-auth-token", "set-cookie"}
UNMASKED_IPV4_RE = re.compile(r"^\d{1,3}\.\d{1,3}\.\d{1,3}\.(?!0$)\d{1,3}$")


def fmt_mb(n_bytes):
    return f"{n_bytes / (1024 * 1024):8.2f} MB"


def fmt_gb(n_bytes):
    return f"{n_bytes / (1024 * 1024 * 1024):.3f} GB"


def classify_path(path):
    if path.startswith("/uploads/bili_cache/"):
        return "static:/uploads/bili_cache"
    if path.startswith("/uploads/"):
        ext = os.path.splitext(path)[1].lower()
        if ext == ".gif":
            return "static:/uploads/*.gif"
        return "static:/uploads/other"
    if path.startswith("/stars/"):
        parts = path.split("/")
        slug = parts[2] if len(parts) > 2 else "other"
        return f"static:/stars/{slug}"
    if path.startswith("/assets/"):
        return "static:/assets/*"
    if path.startswith("/api/room-avatar/") or path.startswith("/api/gh-avatar/") or path == "/api/avatar":
        return "api:avatar-proxy"
    if path.startswith("/api/cosmos/"):
        return "api:/api/cosmos/*"
    if path.startswith("/api/member/") or path.startswith("/api/admin/"):
        return "api:auth-and-admin"
    if path.startswith("/api/"):
        return "api:other"
    if path in ("/", "/data", "/data/", "/admin", "/admin/") or path.startswith("/star/"):
        return "html:pages"
    return "other"


def normalize_uri(uri):
    path = uri.split("?", 1)[0]
    if path.startswith("/api/room-avatar/"):
        return "/api/room-avatar/:id"
    if path.startswith("/api/gh-avatar/"):
        return "/api/gh-avatar/:login"
    if path.startswith("/api/room/"):
        return "/api/room/:id"
    return path


def iter_log_files(log_dir):
    files = []
    for pattern in ("access*.log.gz", "access*.log"):
        files.extend(glob.glob(os.path.join(log_dir, pattern)))
    files = sorted(set(files), key=lambda p: os.path.getmtime(p))
    return files


def open_log(path):
    if path.endswith(".gz"):
        return gzip.open(path, "rt", encoding="utf-8", errors="replace")
    return open(path, "r", encoding="utf-8", errors="replace")


def read_host_counters():
    out = {"ts": datetime.datetime.now(datetime.timezone.utc).timestamp(), "ens4": None, "containers": {}}
    try:
        with open("/proc/net/dev", "r", encoding="utf-8") as f:
            for line in f:
                if "ens4:" in line:
                    parts = line.split(":", 1)[1].split()
                    out["ens4"] = {"rx": int(parts[0]), "tx": int(parts[8])}
                    break
    except Exception:
        pass
    for cname in ("niuniu-caddy-1", "niuniu-api-1", "niuniu-collector-1", "niuniu-postgres-1"):
        try:
            pid = subprocess.check_output(
                ["docker", "inspect", "-f", "{{.State.Pid}}", cname],
                stderr=subprocess.DEVNULL, text=True, timeout=3,
            ).strip()
            if pid and pid.isdigit() and int(pid) > 0:
                with open(f"/proc/{pid}/net/dev", "r", encoding="utf-8") as f:
                    for line in f:
                        if "eth0:" in line:
                            parts = line.split(":", 1)[1].split()
                            out["containers"][cname] = {"rx": int(parts[0]), "tx": int(parts[8])}
                            break
        except Exception:
            pass
    return out


def read_pg_visits():
    try:
        sql = "SELECT day, count(*) AS uv, sum(hits) AS hits FROM site_daily_visits GROUP BY day ORDER BY day DESC LIMIT 5;"
        res = subprocess.check_output(
            ["docker", "exec", "niuniu-postgres-1", "psql", "-U", "niuniu", "-d", "niuniu", "-At", "-F", ",", "-c", sql],
            stderr=subprocess.DEVNULL, text=True, timeout=5,
        )
        rows = []
        for line in res.strip().splitlines():
            parts = line.split(",")
            if len(parts) == 3:
                rows.append((parts[0], int(parts[1]), int(parts[2])))
        return rows
    except Exception:
        return []


def main():
    ap = argparse.ArgumentParser(description="NNCM Phase 0 Traffic Baseline Report (read-only)")
    ap.add_argument("--log-dir", default=DEFAULT_LOG_DIR)
    ap.add_argument("--hours", type=float, default=24.0, help="Lookback window in hours (0 = all logs)")
    ap.add_argument("--top", type=int, default=25, help="Top N paths/subnets to display")
    ap.add_argument("--marker", default=DEFAULT_MARKER, help="Phase 0 baseline start marker JSON")
    ap.add_argument("--no-host", action="store_true", help="Skip host/Docker/Postgres queries")
    args = ap.parse_args()

    now_ts = datetime.datetime.now(datetime.timezone.utc).timestamp()
    cutoff_ts = (now_ts - args.hours * 3600.0) if args.hours > 0 else 0.0

    files = iter_log_files(args.log_dir)
    disk_bytes = sum(os.path.getsize(p) for p in files if os.path.exists(p))

    total_reqs = 0
    total_bytes = 0
    parse_errors = 0
    min_ts = None
    max_ts = None

    by_cat = defaultdict(lambda: [0, 0, 0])       # [reqs, bytes, count_304]
    by_uri = defaultdict(lambda: [0, 0, 0])       # [reqs, bytes, count_304]
    by_subnet = defaultdict(lambda: [0, 0])       # [reqs, bytes]
    by_status = Counter()
    by_enc = Counter()
    by_ref_host = defaultdict(lambda: [0, 0])
    dev_preview = [0, 0]
    bot_traffic = [0, 0]

    # Redaction verification counters
    unmasked_ip_hits = 0
    sensitive_hdr_hits = 0

    for fp in files:
        with open_log(fp) as f:
            for line in f:
                line = line.strip()
                if not line:
                    continue
                try:
                    obj = json.loads(line)
                except Exception:
                    parse_errors += 1
                    continue
                req = obj.get("request")
                if not isinstance(req, dict):
                    continue
                ts = obj.get("ts")
                if isinstance(ts, (int, float)):
                    if cutoff_ts and ts < cutoff_ts:
                        continue
                    if min_ts is None or ts < min_ts:
                        min_ts = ts
                    if max_ts is None or ts > max_ts:
                        max_ts = ts

                sz = int(obj.get("size") or 0)
                status = int(obj.get("status") or 0)
                uri = str(req.get("uri") or "")
                path = uri.split("?", 1)[0]
                norm = normalize_uri(uri)
                cat = classify_path(path)

                total_reqs += 1
                total_bytes += sz
                by_status[status] += 1

                by_cat[cat][0] += 1
                by_cat[cat][1] += sz
                if status == 304:
                    by_cat[cat][2] += 1

                by_uri[norm][0] += 1
                by_uri[norm][1] += sz
                if status == 304:
                    by_uri[norm][2] += 1

                ip = str(req.get("client_ip") or req.get("remote_ip") or "unknown")
                if UNMASKED_IPV4_RE.match(ip):
                    unmasked_ip_hits += 1
                by_subnet[ip][0] += 1
                by_subnet[ip][1] += sz

                req_hdrs = req.get("headers") or {}
                resp_hdrs = obj.get("resp_headers") or {}
                for hmap in (req_hdrs, resp_hdrs):
                    for k in hmap.keys():
                        if k.lower() in SENSITIVE_HEADER_KEYS:
                            sensitive_hdr_hits += 1

                enc = (resp_hdrs.get("Content-Encoding") or ["(uncompressed)"])[0]
                by_enc[enc] += 1

                ua = (req_hdrs.get("User-Agent") or [""])[0]
                ual = ua.lower()
                if "niuniu-dev-preview" in ual:
                    dev_preview[0] += 1
                    dev_preview[1] += sz
                elif (not ua) or any(k in ual for k in BOT_KEYWORDS):
                    bot_traffic[0] += 1
                    bot_traffic[1] += sz

                ref = (req_hdrs.get("Referer") or [""])[0]
                if not ref:
                    ref_host = "(empty)"
                else:
                    try:
                        ref_host = urlparse(ref).hostname or "(invalid)"
                    except Exception:
                        ref_host = "(invalid)"
                by_ref_host[ref_host][0] += 1
                by_ref_host[ref_host][1] += sz

    tz_cst = datetime.timezone(datetime.timedelta(hours=8))
    print("=== NNCM PHASE 0 TRAFFIC BASELINE REPORT ===")
    print(f"Log dir         : {args.log_dir} ({len(files)} files, {disk_bytes / (1024 * 1024):.2f} MiB on disk)")
    if min_ts and max_ts:
        s_t = datetime.datetime.fromtimestamp(min_ts, tz_cst).strftime("%Y-%m-%d %H:%M:%S CST")
        e_t = datetime.datetime.fromtimestamp(max_ts, tz_cst).strftime("%Y-%m-%d %H:%M:%S CST")
        span_h = max((max_ts - min_ts) / 3600.0, 1e-6)
        print(f"Log window      : {s_t} -> {e_t} ({span_h:.2f} hours)")
        print(f"Projected 24h   : {fmt_gb(total_bytes / span_h * 24.0)} (logged HTTP body)")
    else:
        print("Log window      : (no matching records yet)")
    print(f"Total requests  : {total_reqs:,} (parse_errors={parse_errors})")
    print(f"Total body bytes: {fmt_mb(total_bytes).strip()} ({fmt_gb(total_bytes)})")
    print(f"Redaction audit : unmasked_ipv4={unmasked_ip_hits}, sensitive_headers={sensitive_hdr_hits}")

    static_bytes = sum(v[1] for k, v in by_cat.items() if k.startswith("static:"))
    static_reqs = sum(v[0] for k, v in by_cat.items() if k.startswith("static:"))
    if total_bytes > 0:
        print(f"Static share    : {static_bytes / total_bytes * 100:.1f}% of bytes ({static_reqs:,} reqs, {fmt_mb(static_bytes).strip()})")

    print("\n--- BREAKDOWN BY CATEGORY ---")
    print(f"{'Category':30s} | {'Bytes':>11s} | {'Share':>6s} | {'Reqs':>7s} | {'Avg KB':>7s} | {'304%':>5s}")
    for cat, (cnt, sz, c304) in sorted(by_cat.items(), key=lambda x: x[1][1], reverse=True):
        pct = (sz / total_bytes * 100.0) if total_bytes else 0.0
        avg_kb = (sz / max(cnt, 1)) / 1024.0
        r304 = (c304 / max(cnt, 1)) * 100.0
        print(f"{cat:30s} | {fmt_mb(sz)} | {pct:5.1f}% | {cnt:7d} | {avg_kb:7.1f} | {r304:4.1f}%")

    print(f"\n--- TOP {args.top} PATHS BY BYTES ---")
    for uri, (cnt, sz, c304) in sorted(by_uri.items(), key=lambda x: x[1][1], reverse=True)[:args.top]:
        pct = (sz / total_bytes * 100.0) if total_bytes else 0.0
        avg_kb = (sz / max(cnt, 1)) / 1024.0
        print(f"  {fmt_mb(sz)} ({pct:4.1f}%) | {cnt:6d} reqs (304:{c304:4d}) | avg {avg_kb:7.1f} KB | {uri}")

    print("\n--- STATUS CODES & ENCODING ---")
    print("Status   :", dict(by_status.most_common(12)))
    print("Encoding :", dict(by_enc.most_common(10)))
    print(f"DevPrev  : {dev_preview[0]:,} reqs, {fmt_mb(dev_preview[1]).strip()}")
    print(f"Bot/Empty: {bot_traffic[0]:,} reqs, {fmt_mb(bot_traffic[1]).strip()}")

    print("\n--- TOP 10 REFERER HOSTS BY BYTES ---")
    for host, (cnt, sz) in sorted(by_ref_host.items(), key=lambda x: x[1][1], reverse=True)[:10]:
        print(f"  {fmt_mb(sz)} | {cnt:6d} reqs | {host}")

    print("\n--- TOP 10 /24 SUBNETS BY BYTES ---")
    for sub, (cnt, sz) in sorted(by_subnet.items(), key=lambda x: x[1][1], reverse=True)[:10]:
        print(f"  {fmt_mb(sz)} | {cnt:6d} reqs | {sub}")

    if not args.no_host:
        cur = read_host_counters()
        print("\n--- HOST & DOCKER RECONCILIATION ---")
        if cur["ens4"]:
            print(f"Current ens4    : RX={fmt_gb(cur['ens4']['rx'])}, TX={fmt_gb(cur['ens4']['tx'])}")
        for cname, cval in cur["containers"].items():
            print(f"Current {cname:18s}: RX={fmt_mb(cval['rx']).strip()}, TX={fmt_mb(cval['tx']).strip()}")
        if os.path.exists(args.marker):
            try:
                with open(args.marker, "r", encoding="utf-8") as mf:
                    m = json.load(mf)
                dt_h = max((cur["ts"] - m["ts"]) / 3600.0, 1e-6)
                if cur["ens4"] and m.get("ens4"):
                    d_tx = cur["ens4"]["tx"] - m["ens4"]["tx"]
                    d_rx = cur["ens4"]["rx"] - m["ens4"]["rx"]
                    print(f"Since Phase0 start ({dt_h:.2f}h): ens4 TX delta={fmt_mb(d_tx).strip()} ({fmt_gb(d_tx)}), RX delta={fmt_mb(d_rx).strip()}")
                    if args.hours == 0 or dt_h <= args.hours + 0.05:
                        ratio = (total_bytes / d_tx * 100.0) if d_tx > 0 else 0.0
                        print(f"Log/ens4 TX coverage: {ratio:.1f}% (expected ~85-98%; remainder is TLS/TCP headers + collector)")
                    else:
                        print("(Note: run with --hours 0 to align log window with Phase0 start for exact coverage ratio)")
                if "niuniu-caddy-1" in cur["containers"] and "niuniu-caddy-1" in (m.get("containers") or {}):
                    c_tx = cur["containers"]["niuniu-caddy-1"]["tx"] - m["containers"]["niuniu-caddy-1"]["tx"]
                    if c_tx >= 0:
                        if args.hours == 0 or dt_h <= args.hours + 0.05:
                            c_ratio = (total_bytes / c_tx * 100.0) if c_tx > 0 else 0.0
                            print(f"Since Phase0 start ({dt_h:.2f}h): caddy TX delta={fmt_mb(c_tx).strip()}, Log/caddy coverage={c_ratio:.1f}%")
                        else:
                            print(f"Since Phase0 start ({dt_h:.2f}h): caddy TX delta={fmt_mb(c_tx).strip()}")
            except Exception as e:
                print(f"(marker comparison skipped: {e})")
        visits = read_pg_visits()
        if visits:
            print("\n--- POSTGRES DAILY VISITS (RECENT) ---")
            for day, uv, hits in visits:
                print(f"  {day}: UV={uv:,}, hits={hits:,}")


if __name__ == "__main__":
    main()
