# chronicle (backend module)

What happened in a campaign: `src/modules/chronicle`, no content type, table `chronicle_entries`. Untracked: the chronicle is itself a record, its sources keep their history.

## Entries

- `kind`: `STORY`, `NPC`, `LOCATION`, `ITEM`, `QUEST`, `COMBAT`, `REWARD`, `REPUTATION`, `NOTE`, `CHARACTER`, `OTHER`.
- `occurredAt`, `sessionId`. Without one given, the session of its time (`SessionsModuleDependencies.service.sessionIdAt`): not cancelled, from an hour before the start to two hours after the end (start + 4 h without end), nearest start, the one that ran at the game table then before all; else "between sessions".
- Either `text` (written; Markdown with mentions, ≤4000, `textHtml`) or `code` + `params` (recorded; the frontend writes the sentence in the reader's language, names by current name).
- `subjectAssetId`, `visibility` `GM_ONLY`/`PLAYERS` with optional `visibleTo` (user ids), `openThread` with `resolvedAt`, `sourceEventId` (unique).

## Routes

Under `/campaigns/:campaignId/chronicle`:

- `GET` (`chronicle.read`, every member): newest first, keyset pages; filters `sessionId` (or `none`), `kind` (several), `openThreads`, `q`. Players get `PLAYERS` entries meant for them whose subject they read, without `visibleTo`.
- `POST`, `PATCH /:entryId` (`expectedVersion` strict, `resolved`), `DELETE /:entryId?expectedVersion=` (for good): `chronicle.write`, GM/editors.
- 409 reasons:
  - `sessionMissing`
  - `subjectMissing` (subject not readable by the writer)
  - `notMember` with `userIds`
  - `recorded` (a recorded entry changes only session, readers and thread)
  - `notThread`
- Writes log `chronicle.entry*`.

## Sources

- A module emits a domain event from `CHRONICLED_EVENTS` (`#core/chronicle/events`, built with `chronicledEvent`, payload `{ <own ids>, chronicle: ChronicleFact }` of `#core/chronicle/fact`).
- Writes without history put it into the outbox of their transaction themselves (`chronicledDomainEvent` + `eventBus.record`: live state, shares).
- The durable `RecordChronicleEntryHandler` writes one entry per event (`ChronicleService.record`, idempotent by event id; a campaign gone meanwhile is skipped).
- Reported now:
  - quest states (`quest.state`)
  - encounter states (`encounter.state`)
  - experience/milestone/level-up (`character.experience|milestone|level`)
  - live state at the table (`character.state`: damage, healing, death saves, stabilizing, conditions, exhaustion, rests, cast spells; bookkeeping left out)
  - items given (`item.given`)
  - reputation entries (`reputation.entry`, GM only)
  - share reveals (`content.shared`, to the share's players)
  - revealed secrets of places, persons, factions (`content.secretRevealed`)
  - a person's attitude (`npc.attitude`, GM only)
  - scenes entered (`scene.entered`, GM only) and places reached (`location.entered`) at the game table
- A new source adds its event name there.

## Realtime

- Changes send `chronicle` to the members (no ids).
