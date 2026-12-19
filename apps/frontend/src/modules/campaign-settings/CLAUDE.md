# campaign-settings (frontend module)

The settings page of a campaign. Settings pages save choices at once (see Conventions → Forms in `apps/frontend/CLAUDE.md`).

## Pages

- `/k/<campaign>/einstellungen` with the tabs Allgemein, Tischregeln, Spielerrechte, Ruf; players read the table rules at `/k/<campaign>/spiel/tischregeln` (the rules lookup of `ruleset` shows them as a chapter).
- Archived campaigns are read-only.
- "Allgemein" ends with a danger zone: delete for good through `PurgeCampaignDialog` from `campaigns` (the name must be typed); the dashboard's archived campaigns offer the same.

## Tabs described elsewhere

- „Daten“ `/k/<campaign>/einstellungen/daten` (route `campaign-settings-data` here, content in `import-export`; its import drawer is the child route `campaign-settings-data-import`).
- „Ruf“ `/k/<campaign>/einstellungen/ruf`: `reputation`.
- „Gruppe“ (`PartyTab`): `encounters`. „Fortschritt“ (`ProgressionTab`) and the player rights for live state and inventory: `characters`.

## Shared from here

- `useDistance()` (`modules/campaign-settings/distance.ts`) and `DistanceInput`: see Conventions → Distances.
- Language of content: `useContentLanguage` (`contentLanguage.ts`) is what every list and picker shows: the person's own choice (`languageChoice.ts`, per account and campaign in this browser), else `contentFilter.language`, and no narrowing while all content is in one language. `ContentLanguageSwitch` (globe) changes it; it shows itself only with content in several languages: in `ListToolbar`'s `beside-search` (lists of rule content and monsters, with `useLanguageFilter`; wait for `ready`) and below the hits of `ContentReferenceInput` and `LinkedContent`. Quick search and mentions find every language.
- Other modules read the settings through `settingsQuery` (e.g. the player rights in `characters`); the module names `reputation` as a campaign feature (`FrontendModule.features`). Realtime `campaign-settings` reloads the settings.
