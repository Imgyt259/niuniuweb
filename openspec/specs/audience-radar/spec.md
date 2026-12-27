# audience-radar Specification

## Purpose

基于 10 位关联主播的跨房间弹幕与送礼数据，为每位水友自动生成趣味成分画像与跨房分布条，并计算主播间的共同活跃水友重合度，强化社区互动与吃瓜趣味性。

## Requirements

### Requirement: User universe profile and affinity tags
The system SHALL enrich `GET /api/user/<uid>` with `room_breakdown` and deterministic `tags` across the 10 rooms. Authorization MUST run before DB lookup and allow only `super_admin`, the bound owner, or opted-in `profile_public = true` members not in `hidden_uids` (else HTTP 403); non-`super_admin` `/api/users` and `/api/chats/search` MUST push the allowed-UID whitelist into SQL `WHERE` and exclude verification danmaku.

#### Scenario: Cross-room viewer opens detail modal
- **WHEN** an opted-in public user (or the logged-in bound owner themselves) has posted messages in 4 or more configured rooms within the selected range and an authorized viewer opens their user detail modal
- **THEN** the modal displays a visual room distribution bar and renders the corresponding affinity tag badges alongside their stats

#### Scenario: Stranger searches for an unregistered viewer via Ctrl+K or `/api/users`
- **WHEN** a guest or non-`super_admin` member searches a nickname, UID, or chat keyword belonging to an unregistered or private viewer
- **THEN** `GET /api/users` and `GET /api/chats/search` enforce SQL-level UID whitelist filtering, return zero matching records with `opt_in_only: true` and no `has_history_matches` leak, and explain that only opted-in public viewers or their own bound account can be queried

#### Scenario: Bound member opens their own universe profile while private
- **WHEN** a logged-in bound member views their own profile (`/api/user/<own_uid>` or `/data#/me`) with `profile_public = false`
- **THEN** the system returns HTTP 200 with their complete room distribution bar, affinity tags, and 30-day chat/gift history (or a friendly empty state if 0 recent records)

#### Scenario: Opted-in public member is searchable and viewable by others
- **WHEN** a bound member has enabled `profile_public = true` and is not in `hidden_uids`
- **THEN** other visitors can find them via `GET /api/users` and `GET /api/chats/search` without pagination starvation and open their universe profile modal with affinity tags and room distribution

### Requirement: Pairwise shared audience calculation
The system SHALL compute the count of distinct users active (chatted or gifted) in both room A and room B during a given time range so that comparison and detail views can surface audience overlap.

#### Scenario: Comparing two streamers with shared viewers
- **WHEN** the API evaluates overlap between room A and room B over a time range containing users active in both rooms
- **THEN** the response includes the exact `shared_users` count and overlap percentage relative to each room's active user base
