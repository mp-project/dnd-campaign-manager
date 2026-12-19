# locations (backend module)

Places of a campaign (`LOCATION`, the first `STORY` type; `src/modules/locations`) under `/campaigns/:campaignId/locations`. Follows the story pattern in `apps/backend/CLAUDE.md` (Module patterns). Tracked `location`, `locationPosition`, `locationMarker`.

## Hierarchy

- Kind (`type`) decides the level (`LOCATION_TYPE_LEVELS`): `WORLD` 1, `REGION` 2, `CITY`/`VILLAGE`/`CAVE`/`SITE` 3, `DISTRICT` 4 ("Distrikt", a part of a city, village, cave or site), `BUILDING` 5, `ROOM`/`SUBAREA` 6.
- `parentId` (a location id, moving = changing it) must be of a lower level; the one exception is a `SITE` in a `DISTRICT` (`fitsIn`). As a district may also lie in a site, the service walks up and refuses a circle (`PARENT_CIRCLE`). Any kind may stand at the top.
- `LocationsService.placesAbove` gives a place's chain upwards for other modules.
- The parent is a `dependent` reference (`PARENT`):
  - an active child blocks archiving the parent;
  - a kind change breaking a child is 409;
  - nothing is restored into an archived parent;
  - `verifyContent`, issue codes `PARENT_LEVEL`/`PARENT_CIRCLE`/`PARENT_ARCHIVED`/`PARENT_MISSING`; an unknown parent is refused before the write; the check share-locks the parent's asset and row.

## Fields

- `accessibility` (`OPEN`/`RESTRICTED`/`HIDDEN`), `accessCondition` only when not open (`OPEN` clears it; players get it only for `RESTRICTED`).
- `condition` (`INTACT`/`DAMAGED`/`DESTROYED`), `epithet`, `description` (Markdown), `gmNotes`, `secret` revealed by `secretRevealed` (→ `secretRevealedAt`).
- `connections` (jsonb ways to other places of the campaign): `key`, `targetId`, kind, `travelMinutes`, mode, danger, `bidirectional`, GM `note`; no references, so archiving the other end stays possible.

## Answers

- Carry `path` (places above) and `ways` (both directions, `OUT`/`IN`, with the place at the other end).
- `GET …/locations` answers the whole hierarchy in one list (`archived=true` the archived ones, `assetId` one search hit).
- Player view: `path` and `ways` only through places they read; a place hangs below the nearest place above it they read (`parentId`).

## Maps

- Tables `location_positions`, `location_markers`; their history hangs off the place's asset, undoable there by the GM.
- Positions:
  - a place's position per view (`ATLAS` on the map of the place it lies in, `BOARD` on the board beside its siblings; x/y as fractions 0..1 of the picture) is one row per place and view, created the first time and never deleted (off the view = x/y null, listed as `removed` with its version);
  - saved in batches: `PUT …/locations/positions`, `expectedVersion` null for a place never on the view; a stale one is 412 for the whole batch.
- Markers (`…/:locationId/markers`): numbered markers on a place's picture:
  - the number is never handed out twice; label; GM note; `visibility` `GM_ONLY`/`WITH_LOCATION`;
  - optional `targetAssetId` of any content the writer reads (no reference, no foreign key: the content stays archivable/deletable).
- Players get:
  - positions only of places they read whose own parent they read too (else the place hangs elsewhere for them);
  - markers only of places they read, only `WITH_LOCATION`, without note, the target only when they read it.
- The map picture is the place's `asset_media` with role `MAP` (`POST …/assets/covers` with `role: MAP`).

## Realtime

- Changes send `locations` over realtime.
