# data-privacy-opt-in Specification

## Purpose

在全站数据中心落实严格方案 C（选项 A 彻底无金额 + 个人数据 Opt-In 默认私有）最小化隐私暴露策略，确保仅 `super_admin` 可穿透查看内部流水与完整个人档案，并通过原始对象缓存与按 Viewer 内存投影杜绝跨权限泄密。

## Requirements

### Requirement: Strict Option-A server-side revenue stripping under Plan C default
The system SHALL maintain `meta.privacy_revenue_policy` defaulting to `'admin_only'` (Plan C) with `'bound_members'` (Plan B) as a `super_admin`-only toggle. When `canSeeRevenue` is false (all non-`super_admin` callers under Plan C, including station `editor`s), all `/data` and `/` APIs MUST strip every RMB field, compute `share_pct` from danmaku heat, and restrict `/api/group/gifters` and `/api/admin/lottery/discover` to `super_admin`.

#### Scenario: Guest, member, or station editor views Data Center under Plan C
- **WHEN** a guest, non-admin member, or station `editor` requests `/api/overview`, `/api/room/:id`, `/api/pk`, `/api/digest`, or `/api/consumers` while `privacy_revenue_policy` is `'admin_only'`
- **THEN** the JSON sets `revenue_hidden: true`, strips all streamer/guild/leaderboard RMB amounts to `null`, computes `share_pct` from danmaku heat, and returns zero channels to reconstruct RMB revenue

#### Scenario: Super admin views Data Center overview under Plan C
- **WHEN** a browser with a valid `super_admin` `nn_admin_sid` session requests `GET /api/overview`
- **THEN** the JSON payload includes `revenue_hidden: false` and complete streamer/guild revenue figures for internal review

#### Scenario: Super admin switches revenue policy between Plan C and Plan B
- **WHEN** a `super_admin` updates `privacy_revenue_policy` via `POST /api/admin/privacy/policy`
- **THEN** the system persists the policy, advances `cacheEpoch` to clear stale caches, records an audit log, and under `'bound_members'` exposes revenue only to bound members without relaxing personal Opt-In privacy

### Requirement: Unified opt-in privacy resolution and viewer-agnostic caching
The system SHALL evaluate viewer identity (`isSuperAdmin`, `isSelf` matching bound `huya_uid`, or `other`) together with `hidden_uids` (highest precedence) and `member_users` privacy flags (`leaderboard_visibility`, `profile_public`) in memory after reading viewer-agnostic raw caches, SHALL guard caches with `cacheEpoch` against in-flight write races, and SHALL enforce authorization before DB lookup on single-user endpoints so unauthorized or unknown UIDs uniformly return HTTP 403.

#### Scenario: Unregistered or private Huya user appears in live danmaku or gift stream
- **WHEN** a non-`super_admin` caller requests room recent chats/gifts, homepage pulse, or highlight replay containing a message from a non-public user
- **THEN** the server excludes `hidden_uids`, preserves non-hidden event content for room atmosphere, replaces the author's `nick` with a masked label, omits raw `uid` and `avatar`, and sets `clickable: false`

#### Scenario: Opted-in public member appears in live danmaku or leaderboard
- **WHEN** a bound member has enabled `profile_public = true` (or `leaderboard_visibility = 'public'`) and is not in `hidden_uids`
- **THEN** the server returns their full nickname, avatar, verified badge flag, and clickable profile link across the corresponding surfaces

#### Scenario: Cache isolation prevents privilege leakage under both Plan C and Plan B
- **WHEN** a `super_admin` loads `/api/overview`, `/api/room/:id`, `/api/digest`, or `/api/consumers` and a guest or bound member requests the same endpoint immediately afterward
- **THEN** each caller receives a freshly projected response matching their own permission tier and MUST NEVER receive `super_admin` unmasked PII or unauthorized revenue fields
