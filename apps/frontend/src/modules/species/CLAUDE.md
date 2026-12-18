# species (frontend module)

Species (`SPECIES`) and their variants (`SPECIES_VARIANT`). Follows the list page, view, editor and rule content patterns in `apps/frontend/CLAUDE.md` (Content module patterns).

## Pages and list

- GM/editors `/k/<campaign>/kompendium/spezies`, players `…/spiel/kompendium/spezies`; the title follows the glossary term of the ruleset's edition (2014 "Volk").
- Menu: view, release/withdraw, copy with variants as own draft via `POST …/catalog/species/:id/fork`, archive with undo, restore under "Archiviert".
- `ListToolbar` filters: size, creature type (several values each), source.
- Columns: name (cover or species icon), creature type, sizes, base speed, source.

## View

- `SpeciesDialog` (`…/:species`): cover, badges, summary, tiles (size, speed with other movement, creature type), granted features (from level, upgrade/replace), the variants by group (what to choose, each with its features; release state for GM/editors), age and physique, description, text sections.
- Texts in `format.ts` (`useSpeciesFormat`).

## Variants

- Managed from the species dialog (GM/editors, own species): "Variante hinzufügen" per group, edit, a switch "Aktiv" (deactivated variants stay in place, dimmed; `variants.ts` `variantVisibility`), delete with confirmation.
  - A delete refused while used or linked names what blocks and offers "Deaktivieren".
  - Groups without variants are shown in the full view; the species editor points them out.
- A variant's name opens its short overview `VariantContent` (view of `SPECIES_VARIANT`, found via `variantAssetId`): species and group, state, text, features from their level.
- Written in their own `EditorDrawer` (`…/:species/varianten/neu?gruppe=`, `…/:species/varianten/:variant/bearbeiten`).
  - Sections: Grunddaten with group and "Mit der Spezies freigeben", Bild, Merkmale from a level, Beschreibung, Verknüpfungen.
  - `variantEditing.ts`: grant keys unique with the species and other variants; upgrades only of features the species or the variant grants.

## Species editor

- Own species: `…/neu`, `…/:species/bearbeiten`.
- Sections:
  - Grunddaten: creature type, status, release;
  - Bild;
  - Größe und Bewegung: sizes offered with the one without a choice, walking speed, further modes with own distance or "like walking";
  - Alter und Gestalt: lifespan mode; own lifespans only with `SPECIES_SPECIFIC`, never decreasing; height/weight formulas as printed;
  - Merkmale: `FeatureGrantRow` with "from level" in its `options` slot; upgrade/replace only for features of the species at the same level or earlier;
  - Variantengruppen: a group variants belong to can't go;
  - Abschnitte, Beschreibung, Verknüpfungen.
- `speciesEditing.ts`: one flat form; a change to one definition part sends all seven; checks mirror `validateSpeciesDefinition` at the field; grant keys unique together with the variants' (`GET …/species/:id/variants`).
- Class-level and (from 2024) ability-raising features are refused by the API as 409, shown at the row with the rule they break.

## Realtime

- Changes of species and variants send realtime `species` to the members (no ids); every species query sits below `campaignKey(…, "species")`.
