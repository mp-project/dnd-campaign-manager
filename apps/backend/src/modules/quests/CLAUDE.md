# quests (backend module)

Quests of a campaign (`QUEST`; `src/modules/quests`) under `/campaigns/:campaignId/quests`. Follows the story pattern in `apps/backend/CLAUDE.md` (Module patterns), `STORY` like persons.

## Fields

- `type` (`MAIN`, `SIDE`, `WORLD`).
- `state` in the game (`PLANNED`, `OFFERED`, `ACCEPTED`, `COMPLETED`, `FAILED`; new quests are `PLANNED`).
- `giverAssetId` and `handInAssetId` (a person or faction, null hand-in = at the giver) and `locationAssetId` (a place): active content of the campaign when set, no references (issue codes `REFERENCE_MISSING`/`REFERENCE_ARCHIVED` at the field).
- `description` (Markdown), `gmNotes`.
- `goals` (jsonb rows `key`, `text`, `done`, `optional`, `hidden`).
- `prerequisites` (jsonb, only shown): `LEVEL`, `QUEST` with a state, `ITEM` (global too), `REPUTATION` with `minPoints`, `OTHER` text; named content must exist.
- `items`: compendium items with `role` `NEEDED`/`FOUND`/`HANDED_IN`, references `QUEST_ITEM`.
- `rewards`: `experience`, `coins` per currency, `items` with quantity (references `REWARD`), `other` text, `reputation` per subject with `success`/`failure` points.
- `repeatable` with optional `maxRuns`, `run`.
- Items are checked in `verify` and stay in use (`usesContent`).

## State and runs

`state` and `run` change only through these routes; both GM/editors (`quests.changeState`), not undone through the history (`revertible: false`):

- `POST …/:questId/state` (`expectedVersion` strict):
  - reaching `COMPLETED`/`FAILED` books the reward's reputation through `ReputationModuleDependencies.service.applySource` (source `QUEST`, `sourceKey` `<run>:<outcome>`, once per key);
  - subjects without an active account are answered in `reputation.missing`; nothing is booked while the campaign keeps no reputation;
  - leaving an outcome takes its booking back (`withdrawSource`, shares included);
  - answer `reputation` with `booked`/`withdrawn`/`missing` or null.
- `POST …/:questId/rerun` (repeatable and finished, below `maxRuns`): next run, `OFFERED`, every goal open; 409 reasons `notRepeatable`, `notFinished`, `maxRuns`.

## Answers

- Name what they refer to in `references` (`assetId`, `assetType`, current name) and carry `progress` (goals done/total).
- `GET …/quests?involvedAssetId=` lists the quests a person or faction gives or takes back or that play at a place (for players only when they read that content, else empty).
- Player view: no GM notes, prerequisites, reputation rewards, hidden goals; giver, hand-in, place and items only when they read them.

## Realtime

- Changes send `quests` over realtime (`PublishQuestChangesHandler`, also for names of persons, factions, places, items).
