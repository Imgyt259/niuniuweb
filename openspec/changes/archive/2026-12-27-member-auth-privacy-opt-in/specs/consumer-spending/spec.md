# Spec Delta

## MODIFIED Requirements

### Requirement: Consumer spending leaderboard API and channel
The system SHALL provide `GET /api/consumers` and `#/gifters` with range/group filtering, search, sorting, pagination, summary stats, and luckiest/unluckiest highlights. Non-`super_admin` callers under Plan C (`revenue_hidden: true`) MUST receive Option-A amount-free output (nulling total/row/per-room RMB amounts while keeping `roi_pct`, `pnl_direction`, `count`, and anonymized `神秘水友 #N` ranks; own row preserves full figures), disallowing single-boss group filters and non-public search.

#### Scenario: User searches and sorts big spenders on `#/gifters`
- **WHEN** a non-`super_admin` user opens `#/gifters`, filters a time range, searches an opted-in `'public'` nickname, or sorts by ROI (`roi_desc`/`roi_asc`) or participation count
- **THEN** the page displays matching opted-in cards (with verified badge per visibility tier) alongside anonymous placeholder rows (`神秘水友 #N`, `uid: null`, `clickable: false`), showing `roi_pct`, PnL direction, and supported streamer names without exposing RMB amounts for other users

#### Scenario: Unregistered top spender appears as an anonymous placeholder
- **WHEN** the #1 spender in the selected range has not registered and opted into leaderboard display, and a guest or another member opens `#/gifters`
- **THEN** `GET /api/consumers` renders rank #1 (and any matching `luckiest`/`unluckiest` highlight) as `神秘水友 #1` / `神秘水友` with `uid: null`, `uid_masked: null`, `avatar: ''`, `clickable: false`, and stripped RMB amounts under Plan C

#### Scenario: Bound member views their own row on the leaderboard
- **WHEN** a logged-in bound member opens `#/gifters` while their own `leaderboard_visibility` is `'anonymous'`
- **THEN** other non-public spenders remain anonymous amount-free placeholders while the member's own row is highlighted with their full nickname, own spend/output/PnL figures, and a clickable link to `/data#/me`

#### Scenario: Searching an unregistered or non-public user on `#/gifters` reveals nothing
- **WHEN** a non-`super_admin` visitor searches for the nickname or UID of an unregistered, `'anonymous'`, or `'masked'` user on `#/gifters`
- **THEN** `GET /api/consumers` returns zero matching items for that user and does not leak their existence, nickname, or totals

### Requirement: Individual spender profile with accordion gift breakdown and ticket ROI
The system SHALL provide `GET /api/consumer/<uid>` and `#/gifter/<uid>` displaying summary spend/output/PnL, `主播消费` accordion breakdowns, `门票回报率` ROI tables, and `逐日与记录` daily bars and affinity tags. Authorization MUST run before cache/DB lookup and restrict access to `super_admin`, the bound owner of `<uid>`, or any caller when `<uid>` has `profile_public = true` and is not in `hidden_uids` (returning unmasked nick when authorized, else HTTP 403 `PRIVACY_PROTECTED`).

#### Scenario: User expands a streamer row inside a spender's detail page
- **WHEN** an authorized viewer (`super_admin`, self, or any caller viewing an opted-in public member) clicks a streamer row on `#/gifter/<uid>` under the `主播消费` tab
- **THEN** the row expands in-place showing a `消费明细` / `产出明细` toggle and an aggregated table of gift names, quantities, and RMB amounts

#### Scenario: User inspects ticket ROI on a spender's detail page
- **WHEN** an authorized viewer switches to the `门票回报率` tab on `#/gifter/<uid>`
- **THEN** the view displays a 5-column table (`门票`, `投入`, `产出`, `回报率`, `净盈亏`) for each activity participated in, or a clear empty state if only direct gifts were sent

#### Scenario: Stranger attempts to open a private, hidden, or unknown spender URL directly
- **WHEN** a guest or another member navigates directly to `#/gifter/<uid>` for an unregistered, `profile_public = false`, `hidden_uids`, or non-existent UID
- **THEN** `GET /api/consumer/<uid>` returns HTTP 403 `PRIVACY_PROTECTED` before querying activity existence, and the UI displays a friendly privacy-protected card with login/bind guidance

#### Scenario: Bound member inspects their own full consumer ledger
- **WHEN** a logged-in member bound to `<uid>` opens `#/gifter/<uid>` (or `/data#/me`)
- **THEN** the API returns HTTP 200 with their unmasked nickname, full accordion gift breakdown, ticket ROI table, and daily bars (or a friendly empty state if 0 recent records) even when `profile_public` is `false`
