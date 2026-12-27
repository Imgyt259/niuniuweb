# danmaku-highlights Specification

## Purpose

利用已实时入库的中文弹幕时间序列自动发现 10 个直播间内的弹幕爆发名场面，提取高光热词并提供时间片弹幕回放，帮助错过直播的观众快速回顾全站高能时刻。

## Requirements

### Requirement: Automatic danmaku spike detection
The system SHALL provide `GET /api/highlights?range=&room=&limit=` that aggregates chats into fixed time buckets (1-minute buckets for single-day ranges, 5-minute buckets for multi-day ranges), computes each room's active baseline density, and detects highlight spikes where bucket volume exceeds both the room baseline multiplier and a minimum message threshold.

#### Scenario: Danmaku surge triggers a highlight event
- **WHEN** a room normally averages 10 chats per minute and receives 85 chats within a 1-minute bucket
- **THEN** `/api/highlights` returns a highlight card containing the room metadata, peak timestamp, bucket message count, spike multiplier, and top repeated keywords from that bucket

#### Scenario: Quiet period produces no false highlights
- **WHEN** all rooms have low chat activity below the minimum highlight threshold during the selected range
- **THEN** `/api/highlights` returns an empty `items` array and the UI renders a clear empty-state explanation

### Requirement: Highlight window danmaku replay
The system SHALL provide `GET /api/highlights/replay?room=<id>&ts=<ms>&window_sec=<sec>&token=<hmac>` returning chronological danmaku around a genuine highlight timestamp (capped at 200 messages, `window_sec <= 120` for non-`super_admin`) while excluding verification/reset danmaku and `hidden_uids`. Non-`super_admin` callers MUST present a valid HMAC `replay_token` issued by `GET /api/highlights`, and non-public authors MUST have masked nicknames, omitted raw `uid`, and `clickable: false`.

#### Scenario: User replays a highlight moment
- **WHEN** a user clicks "回放弹幕" on a highlight card in `#/highlights` (passing its signed `replay_token`)
- **THEN** the system verifies the token, returns the chronological chat stream around that timestamp (excluding verification danmaku and `hidden_uids`), keeps opted-in public and self authors clickable, and masks non-public authors

#### Scenario: Guest replays a highlight moment containing unregistered viewers
- **WHEN** a guest clicks "回放弹幕" on a highlight card containing messages from unregistered viewers
- **THEN** those messages render normally for room atmosphere with masked nicknames, omitted raw `uid`, and non-clickable labels

#### Scenario: Scraper attempts to enumerate arbitrary timestamps on `/api/highlights/replay`
- **WHEN** a non-`super_admin` caller requests `/api/highlights/replay` with an arbitrary `ts` lacking a valid HMAC `replay_token`
- **THEN** the system MUST reject the request with HTTP 403 and prevent bulk scraping of private chat history
