# member-auth-huya-binding Specification

## Purpose

为牛牛宇宙社区提供独立于管理员后台的水友账号体系（免手机号、异步 scrypt、自助注销）、基于 6 位活跃唯一弹幕口令与防劫持令牌的虎牙反向认证绑定与找回密码能力，以及个人中心隐私开关与「我的数据账本」。

## Requirements

### Requirement: Isolated member account registration and session authentication
The system SHALL provide phone-free member account endpoints (`captcha`, `register`, `login`, `logout`, `me`, `password`, `delete`) using username + password with async salted `scrypt` hashing, trusted-proxy IP rate limiting, and an `HttpOnly`, `SameSite=Lax` cookie (`nn_member_sid`) physically isolated from `/admin` (`nn_admin_sid`).

#### Scenario: New viewer registers and logs in without a phone number
- **WHEN** a visitor solves the arithmetic captcha and submits a unique username (3–24 chars) and password (6–72 chars) to `POST /api/member/register` within IP rate limits
- **THEN** the system creates a `member_users` record with default private flags (`leaderboard_visibility = 'anonymous'`, `profile_public = false`), establishes a 30-day `nn_member_sid` session, and returns the sanitized member profile

#### Scenario: Guest checks session status without console errors
- **WHEN** an unauthenticated visitor requests `GET /api/member/me`
- **THEN** the system returns HTTP 200 with `{ logged_in: false, member: null }` instead of HTTP 401 so normal page loads produce zero failed network requests

#### Scenario: Member session cannot access admin endpoints
- **WHEN** a logged-in member holding only `nn_member_sid` sends a request to any `/api/admin/*` endpoint
- **THEN** the system MUST reject the request with HTTP 401 and MUST NOT grant any administrative privilege

#### Scenario: Member changes password or deletes account
- **WHEN** a logged-in member confirms their current password on `POST /api/member/password` or `POST /api/member/delete`
- **THEN** password change invalidates all other sessions for that account, and account deletion cascade-deletes the member record, clears `nn_member_sid`, and immediately reverts their Huya UID to default private state

#### Scenario: Registration and login rate limiting prevents abuse
- **WHEN** the same trusted client IP exceeds registration or login rate-limit windows
- **THEN** the system SHALL return HTTP 429 with a clear Chinese retry prompt

### Requirement: Reverse Huya account binding via live-room verification danmaku
The system SHALL allow an unbound logged-in member to generate a single-use, 5-minute, globally active-unique 6-digit code (`POST /api/member/huya/bind/start`, e.g., `牛牛认证 839214`), and SHALL verify ownership (`POST /api/member/huya/bind/verify`) via full-message matching on `chats LEFT JOIN users` within a 2-second clock tolerance inside an atomic DB transaction so the sender's valid `uid`, `nick`, and `avatar` are uniquely bound across active members.

#### Scenario: Member completes reverse binding by sending verification danmaku
- **WHEN** a logged-in unbound member generates a 6-digit code, posts it as a standalone message in any monitored Niuniu room within 5 minutes, and polls `POST /api/member/huya/bind/verify`
- **THEN** waiting polls return HTTP 200 `{ status: 'pending' }`, and once matched the system atomically consumes the code, binds `huya_uid` uniquely, and syncs `huya_nick` and `huya_avatar` from `users`

#### Scenario: Duplicate binding of an already-bound active Huya UID is rejected
- **WHEN** a verification danmaku comes from a `huya_uid` already bound to another active (`disabled = 0`) member account
- **THEN** the system MUST reject the binding with HTTP 409 `HUYA_UID_TAKEN` and explain that this Huya account is already bound

#### Scenario: Verification danmaku is excluded from public chat feeds and keywords
- **WHEN** any verification or password-reset code message matching the system prefix is ingested into `chats`
- **THEN** public chat search, room chats, user profiles, highlight replays, highlight keywords/samples, daily digest keywords, rollup top keywords, and homepage pulse MUST exclude those messages

### Requirement: Huya unbinding and anti-hijack danmaku password reset
The system SHALL allow a bound member to unbind their Huya account (`POST /api/member/huya/unbind`) after confirming their password (resetting public privacy flags to private), and SHALL allow password recovery (`POST /api/member/password/reset/start` and `POST /api/member/password/reset/confirm`) by username or bound `huya_uid` using a browser-bound `HttpOnly` `reset_token` combined with a 6-digit reset danmaku from the bound Huya account.

#### Scenario: Member unbinds their Huya account
- **WHEN** a bound member submits their current password to `POST /api/member/huya/unbind`
- **THEN** the system clears `huya_uid`, resets `leaderboard_visibility` to `'anonymous'` and `profile_public` to `false`, and stops displaying their identity publicly

#### Scenario: Bound member resets a forgotten password without hijacking risk
- **WHEN** a user initiates reset by username or bound `huya_uid`, receives a browser-bound `reset_token` cookie and 6-digit code, sends the reset danmaku from their bound Huya account, and confirms with a new password
- **THEN** the system verifies BOTH the `reset_token` and sender `uid === target_huya_uid`, atomically consumes the code, updates the password hash, invalidates all prior sessions, and returns the account `username`

#### Scenario: Bystander observing public reset danmaku cannot hijack the account
- **WHEN** an attacker observes a victim's `牛牛改密` message in Huya chat and calls `POST /api/member/password/reset/confirm` without the victim's `reset_token`
- **THEN** the system MUST reject the request with HTTP 403 and MUST NOT modify the victim's password

### Requirement: Self-service privacy preference controls and personal data ledger
The system SHALL provide `POST /api/member/privacy` for bound members to independently control `leaderboard_visibility` (`'anonymous'` default, `'masked'`, or `'public'`) and `profile_public` (`false` default or `true`), and SHALL provide `GET /api/member/ledger` and `/data#/me` allowing a bound member to inspect their own full 30-day danmaku, gift spending, and blind-box ROI records even when private or when zero recent records exist.

#### Scenario: Newly bound member defaults to fully private while seeing own full ledger
- **WHEN** a member finishes binding their Huya account without changing privacy switches
- **THEN** their `/data#/me` view returns HTTP 200 displaying their unmasked Huya nickname and full 30-day ledger (or a friendly empty state if 0 recent records), while strangers see them as anonymous and cannot search or open their profile

#### Scenario: Member updates privacy switches and changes take effect immediately
- **WHEN** a bound member switches `leaderboard_visibility` or `profile_public` via `POST /api/member/privacy`
- **THEN** the system persists the preference, invalidates `memberPrivacyMap` and homepage cache immediately, and reflects the updated visibility across `/data` and `/`

### Requirement: Optional member identity attribution on community submissions
The system SHALL keep wall notes, memes, clips, and gallery submissions open to guests without requiring login, while deprecating unverified guest-entered `wall_notes.huya_uid`, never exposing raw `huya_uid` on public endpoints, and automatically attaching `member_id` and a non-spoofable verified Huya badge marker when a bound member submits content.

#### Scenario: Logged-in bound member posts a wall note
- **WHEN** a logged-in bound member submits a wall note on `/` or `/star/<slug>`
- **THEN** the note is published with `member_verified = 1`, displays a verified-viewer badge alongside their verified Huya identity, and never exposes raw `huya_uid` in public JSON
