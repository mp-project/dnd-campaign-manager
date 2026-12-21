# campaign-settings (backend module)

Table `campaign_settings`, one row per campaign, tracked `campaignSettings`, history GM only.

## Rules

- One jsonb column per section with defaults (`version` 0 until first write with `expectedVersion: 0`); sections only when they have an effect.
- Every section is written by its own `PATCH …/settings/<section>`, GM only, and read by other modules via `CampaignSettingsModuleDependencies.service.<section>` where named.
- Refused while archived, also on undo/restore (guard share-locks via `CampaignsService.assertWritable`).
- Changes send `campaign-settings` over realtime.

## Sections

- `playerRights` (`PATCH …/settings/player-rights`, not revertible; read via `CampaignSettingsModuleDependencies.service.playerRights`):
  - `shareNotes`, default true;
  - `changeHitPoints`, default true: players track their own characters' live state;
  - `manageInventory`, default true: players run their own characters' inventory.
- Table rules (`PATCH …/settings/table-rules`).
- `units` (`PATCH …/settings/units`): `distance` `FEET` (default) or `METRES`, `weight` `POUNDS` (default) or `KILOGRAMS`; content always stores feet and pounds, only the frontend converts.
- `contentFilter` (`PATCH …/settings/content-filter`): `language` `de`/`en` or null: the language translated content is shown in while a person asked for none (`contentLanguageOf`, `ports.contentLanguage`). Null means the owner's language (`CampaignsService.ownerLanguageOf`; null for workbenches and official campaigns, which show the original).
- `reputation` (`PATCH …/settings/reputation`; read via `CampaignSettingsModuleDependencies.service.reputation`): `enabled`, default false; `sharePercent` 0/10/25/50, default 25.
- `party` (`PATCH …/settings/party`; read via `CampaignSettingsModuleDependencies.service.party`): the group encounters are planned for until characters exist: `size` 1..10, `level` 1..20, default 4 × 1.
- `progression` (`PATCH …/settings/progression`; read via `CampaignSettingsModuleDependencies.service.progression`): how characters advance: `mode` `XP` (default, the ruleset's experience thresholds) or `MILESTONE`; `rollHitPoints` default false.
- `gameTable` (`PATCH …/settings/game-table`): `view` `BOOK` (default) or `SCROLL`, how the game table looks to game master and editors; only the frontend reads it.
