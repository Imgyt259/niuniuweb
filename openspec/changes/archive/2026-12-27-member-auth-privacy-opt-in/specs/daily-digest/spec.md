# Spec Delta

## MODIFIED Requirements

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
