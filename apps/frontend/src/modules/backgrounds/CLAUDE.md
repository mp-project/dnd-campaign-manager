# backgrounds (frontend module)

Backgrounds (`BACKGROUND`) of the compendium. Follows the list page, view, editor and rule content patterns in `apps/frontend/CLAUDE.md` (Content module patterns).

## Pages and list

- GM/editors `/k/<campaign>/kompendium/hintergruende`, players `…/spiel/kompendium/hintergruende`.
- Menu as for feats; the copy goes through `POST …/catalog/backgrounds/:id/fork` (next free code, pictures kept).
- `ListToolbar` filters: ability (several values via `enumListQueryDto`: backgrounds naming any of them), source.
- Columns: name (cover or backgrounds icon), ability scores, skills (list entries carry `skills`: the fixed skill grants), source.

## View

- `BackgroundDialog` (`…/:background`): cover, badges, summary, what the background gives (ability increases, proficiencies, feat), granted features, equipment options, description, text sections (GM-only ones marked; players never get them), roll tables.
- What it gives is written as sentences from `format.ts` (`useBackgroundFormat`); referenced tools, feats, features and items by current name.

## Editor

- Own backgrounds: `…/neu`, `…/:background/bearbeiten`.
- Sections:
  - Grunddaten (customizing only before 2024);
  - Bild;
  - Attributswerte: +3 over three abilities from 2024, fixed increases or none before;
  - Übungen: fixed or a choice; skills and languages by code, tools as items; a choice without options offers any;
  - Talent: a named feat or by category, origin only from 2024;
  - Merkmale: `FeatureGrantRow` without choices;
  - Ausrüstung: options of items, coins or both; entries a named item or by item/tool category;
  - Abschnitte (GM-only ones);
  - Würfeltabellen: ranges covering the die without overlap, "Bereiche verteilen";
  - Beschreibung, Verknüpfungen.
- `backgroundEditing.ts` + `backgroundParts.ts`: one flat form; a change to one definition part sends all seven; checks mirror `validateBackgroundDefinition`/`validateBackgroundEdition` at the field with the edition year of the campaign's ruleset (`useRuleset`); a new background starts with the edition's ability rule.

## Realtime

- Changes send realtime `backgrounds` to the members (no ids); every backgrounds query sits below `campaignKey(…, "backgrounds")`.
