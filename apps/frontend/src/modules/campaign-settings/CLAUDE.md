# campaign-settings (frontend module)

The settings page of a campaign. Settings pages save choices at once (see Conventions → Forms in `apps/frontend/CLAUDE.md`).

## Pages

- `/k/<campaign>/einstellungen` with the tabs Allgemein, Tischregeln, Spielerrechte, Ruf; players read the table rules at `/k/<campaign>/spiel/tischregeln` (the rules lookup of `ruleset` shows them as a chapter).
- Archived campaigns are read-only.
- `GameTableCard` in "Allgemein" chooses how `game-table` shows the running session (book or one page to scroll).
- "Allgemein" ends with a danger zone: delete for good through `PurgeCampaignDialog` from `campaigns` (the name must be typed); the dashboard's archived campaigns offer the same.

## Tabs described elsewhere

- „Daten“ `/k/<campaign>/einstellungen/daten` (route `campaign-settings-data` here, content in `import-export`; its import drawers are the child routes `campaign-settings-data-import` and, for datasets into official content, `campaign-settings-data-dataset`).
- „Ruf“ `/k/<campaign>/einstellungen/ruf`: `reputation`.
- „Gruppe“ (`PartyTab`): `encounters`. „Fortschritt“ (`ProgressionTab`) and the player rights for live state and inventory: `characters`.

## Shared from here

- `useDistance()` (`modules/campaign-settings/distance.ts`) and `DistanceInput`: see Conventions → Distances. `useWeight()` (`weight.ts`) and `WeightInput` do the same for weights (1 pound = 0.5 kg).
- Language of content: `useContentLanguage` (`contentLanguage.ts`) is the language translated content shows in: the person's own choice (`@/core/content/languageChoice`, per campaign in this browser; the API client sends it as `x-content-language`), else the campaign's as the API answers it. Changing it reloads the campaign's queries. `ContentLanguageSwitch` (globe) stands beside the search of content lists (`ListToolbar`'s `beside-search`) and shows itself only with content in several languages.
- Other modules read the settings through `settingsQuery` (e.g. the player rights in `characters`); the module names `reputation` as a campaign feature (`FrontendModule.features`). Realtime `campaign-settings` reloads the settings.
