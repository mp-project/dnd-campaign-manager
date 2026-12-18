# factions (backend module)

Factions of a campaign (`FACTION`, "Fraktionen" in the UI; `src/modules/factions`) under `/campaigns/:campaignId/factions`. Follows the story pattern in `apps/backend/CLAUDE.md` (Module patterns), `STORY` like persons.

## Fields

- `type` (`GUARD`, `ORDER`, `GUILD`, `UNDERGROUND`, `REALM`, `LEAGUE`).
- `state` in the game world (`ACTIVE`, `WEAKENED`, `DISSOLVED`): a plain field; its own route with an event comes with the chronicle.
- `seatLocationAssetId`: an active place of the campaign when set, `LOCATION_MISSING`/`LOCATION_ARCHIVED`; no reference, like a person's place.
- `approxMembers` (the GM's estimate), `epithet`, `emblem` (coat of arms or sign, text), `motto`, `goals` and `description` (Markdown), `gmNotes`, `secret` with `secretRevealed`.
- The emblem picture is the cover.

## Members and relationships

- Members are asset links `MEMBER_OF` (person → faction, metadata `role` `MEMBER`/`LEADER`), set through the person's link routes; leadership is only this, several leaders allowed.
- Relationships between factions are `FACTION_RELATIONSHIP` links (`kind` `ALLIED`, `TRADE_PARTNER`, `NEUTRAL`, `RIVAL`, `HOSTILE`), a symmetric relation (`AssetRelationDefinition.symmetric`): stored once whichever faction is the source; a reverse duplicate is 409 by the unique index `asset_links_symmetric_unique_idx`.

## Answers

- Detail: `seat`, `members` (leaders first) and `relationships` (`OUT`/`IN` = on which side the link is stored).
- Lists: `leaders`, `memberCount`, `relationships`.
- `GET …/factions?memberAssetId=` lists a person's factions with its `membership` (`linkId`, `role`).
- Player view: no state, estimate, GM notes, unrevealed secret; seat, members and other factions only when they read them.
- Reputation (column, filter, account) comes with `reputation`.

## Realtime

- Changes send `factions` over realtime (`PublishFactionChangesHandler`, also for `MEMBER_OF`/`FACTION_RELATIONSHIP` links and names of persons/places).
