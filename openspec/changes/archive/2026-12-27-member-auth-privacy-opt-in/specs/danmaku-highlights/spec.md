# Spec Delta

## MODIFIED Requirements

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
