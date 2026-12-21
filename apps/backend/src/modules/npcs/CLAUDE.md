# npcs (backend module)

Persons of a campaign (`NPC`, "Personen" in the UI; `src/modules/npcs`) under `/campaigns/:campaignId/npcs`. Follows the story pattern in `apps/backend/CLAUDE.md` (Module patterns), `STORY` like locations.

## Fields

- `role` (`ALLY`, `AUTHORITY`, `SCHOLAR`, `MERCHANT`, `MENTOR`, `CRIMINAL`, `NEUTRAL`) with free `roleLabel`.
- `attitude` towards the group (`HOSTILE` … `ALLIED`; the group's reputation is another module).
- `lifeStatus` (`ALIVE`, `DEAD`, `MISSING`, `UNKNOWN`).
- Species as `speciesAssetId` (a `SPECIES` reference the campaign may use, checked in `verify`; `usesContent`, so the species stays in use) or free `speciesText`: never both; naming one clears the other.
- `locationAssetId`: an active place of the campaign when set, refused with `LOCATION_MISSING`/`LOCATION_ARCHIVED`; no reference, so the place stays archivable and the person keeps naming it; list filter `locationAssetId`.
- `epithet`, `appearance`, `voice` (GM), `description` (Markdown), `gmNotes`, `secret` with `secretRevealed` (like locations).

## Relationships

- Asset links of the relation `NPC_RELATIONSHIP` (registered by npcs), set through the link routes.
- Metadata `kind`: `ALLY`, `CONFIDANT`, `FRIEND`, `FAMILY`, `RIVAL`, `ENEMY`, `BUSINESS_PARTNER`, `SUBORDINATE`, `DISTRUSTS`.
- Read source → target: `SUBORDINATE` the source is subordinate to the target, `DISTRUSTS` the source distrusts it, the others both ways alike.
- Answers name them in both directions (`OUT`/`IN`, `AssetLinksService.linksOfRelation`), with `species` and `location` by current name.
- Link history events carry the relation as `kind`.

## Stat block

- A person may have a stat block (an `actors` row found by its asset, no column on `npcs`) and a `level` (1..20, null = 1) for its proficiency bonus.
- Create takes `statBlock`. Update takes `statBlock` as changed parts with the actor's `expectedVersion` (null = add one, missing parts default; a version that doesn't match is 412) or `statBlock: null` to remove it (soft delete, not undoable).
- The full view carries `level` and `statBlock` with `derived`, list items `hasStatBlock`; players never get either.

## Player view

- No attitude, life status, voice, GM notes, unrevealed secret; species, place and related persons only when they read them.
- Impressions per character and "met" come with later modules.

## Realtime

- Changes send `npcs` over realtime (`PublishNpcChangesHandler`, also for `NPC_RELATIONSHIP` links; stat block changes only to GMs/editors).
