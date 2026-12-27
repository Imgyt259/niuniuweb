# daily-digest Specification

## Purpose

引入极轻量长期每日汇总表并每日自动生成「牛牛每日晚报」瑞士报纸风战报，支持历史日期回看与一键导出高清 PNG 分享卡片，突破 60 天明细保留限制并提升粉丝群传播力。

## Requirements

### Requirement: Lightweight long-term daily rollup persistence
The system SHALL maintain a `daily_room_stats` table (one row per room per `Asia/Shanghai` calendar day storing revenue_fen, chats, chat_users, gift_users, active_users, gift_count, peak_online, live_seconds, top_gifter_uid, top_gifter_fen, and top_keyword) that is NOT deleted by the 60-day raw detail cleanup job.

#### Scenario: Daily rollup survives 60-day raw cleanup
- **WHEN** the hourly cleanup job deletes raw `chats` and `gifts` rows older than 60 days
- **THEN** historical rows in `daily_room_stats` remain intact so long-term trends and past digests continue to load

### Requirement: Daily digest report API and view
The system SHALL provide `GET /api/digest?date=YYYY-MM-DD` returning daily awards across the 10 rooms (top room, longest live, top chatter, top single gift, hot keywords, boss vs staff, and highlights). Under Plan C (`admin_only`), non-`super_admin` callers MUST receive `revenue_hidden: true` with all RMB fields stripped (including PNG export), danmaku-based `share_pct`/ranking/headlines, `hidden_uids` filtering, and anonymized non-public award winners.

#### Scenario: User views today's or a past date's digest
- **WHEN** a user opens `#/digest` or selects a previous date in the date picker (live or rollup source)
- **THEN** the page and its PNG export render the Swiss newspaper-style daily digest card with all permitted awards, hiding all RMB amounts for non-`super_admin` callers under Plan C and showing graceful fallback labels for dates before `collection_started_at`

#### Scenario: Guest views daily digest under Plan C
- **WHEN** a guest opens `#/digest` while `privacy_revenue_policy` is `'admin_only'`
- **THEN** `GET /api/digest` sets `revenue_hidden: true`, nulls all RMB revenue and gift amount fields (including `awards.longest_live.revenue`, `awards.top_single_gift.amount`, `awards.top_gifter.amount`, `boss_vs_staff.*.revenue`, and `ranking[].revenue`), computes `share_pct` from chats, filters `hidden_uids` and verification danmaku, and renders non-public award winners as `'神秘水友'` without clickable UIDs

#### Scenario: Super admin views daily digest for internal review
- **WHEN** a logged-in `super_admin` opens `#/digest`
- **THEN** `GET /api/digest` sets `revenue_hidden: false` and includes full RMB revenue figures alongside all awards

### Requirement: One-click shareable PNG poster export
The system SHALL provide a client-side "保存战报长图" button on `#/digest` that renders the current daily digest card onto an HTML5 Canvas (without external third-party CDN libraries) and triggers a clean PNG file download.

#### Scenario: User exports daily digest image
- **WHEN** user clicks "保存战报长图" on `#/digest`
- **THEN** the browser generates a crisp high-DPI PNG image of the digest card and downloads it as `nncm-digest-YYYY-MM-DD.png`
