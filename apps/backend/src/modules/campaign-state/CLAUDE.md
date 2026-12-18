# campaign-state (backend module)

The state of a campaign's game that isn't content (`src/modules/campaign-state`, no content type). For now only story flags ("Story-Merker"); later the table's state: whereabouts, places visited, persons met.

## Flags

- Table `campaign_flags`, tracked `campaignFlag`: history without asset root, GM/editors read and undo, restoring a version the GM's; `guard` refuses while the campaign is archived, undo/restore included.
- Fields:
  - `name` (1..120, unique per campaign among non-deleted regardless of case, 409 `details.reason` `nameTaken`);
  - `description` (≤500);
  - `isSet`, `setAt` (stamped when set, cleared when unset).

## Routes

Under `/campaigns/:campaignId/flags`, GM/editors only (`campaignState.read`/`campaignState.change`, `campaignRoleDenial: "notFound"`):

- `GET` (all by name, `{ data }`), `POST`;
- `PATCH /:flagId` (`expectedVersion` strict, 412);
- `DELETE /:flagId?expectedVersion=`: soft delete, no undo; 409 `flagInUse` with `usages` `[{ id, name, assetId }]` while a registered provider names it.

## Published and realtime

- `CampaignStateModuleDependencies.service`:
  - `flagsAmong(campaignId, ids, db)`: existing ones, share-locked, so a write naming a flag and its deletion wait for each other;
  - `registerFlagUsage(provider)` (storylines registers one).
- Changes send `campaign-state` to GMs/editors (`PublishCampaignStateChangesHandler`).
