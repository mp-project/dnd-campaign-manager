# items (frontend module)

Compendium items (`ITEM`). Follows the list page, view, editor and rule content patterns in `apps/frontend/CLAUDE.md` (Content module patterns).

## Pages and list

- GM/editors `/k/<campaign>/kompendium/gegenstaende` (source, release, status), players `/k/<campaign>/spiel/kompendium/gegenstaende` (player view).
- Menu as in the rule content pattern; the copy goes through `fork`, and a copy of the campaign's own item gets the next free code.
- `ListToolbar` filters: category, rarity, attunement, source incl. "Archiviert" for GM/editors (several values each).
- Columns: name (cover thumbnail), category, rarity, attunement (only from `2xl`, else the table would scroll), cost, source (for GM/editors with who sees it and the status).
- Attunement is named only where required, with the one text `ATTUNEMENT_LABEL` (`modules/items/model.ts`).

## View

- `ItemDialog` (`…/:item`) is the shared "view" building block.
- It shows cover, category, badges and summary, then sections with headings:
  - values as tiles with the weapon's properties;
  - details;
  - what the item does (`ItemWorkings`: effects as sentences with activation, granted features and spells by current name with `UnavailableNote`, recharge, sentience);
  - description and (full view) GM notes.

## Editor

- Own items: `…/neu`, `…/:item/bearbeiten`.
- Sections:
  - Grunddaten;
  - Bild (`CoverPicker` saves the cover at once);
  - Eigenschaften: the category's values, then magic with recharge and sentience, each under its own heading; magic items can leave their base open (`ItemBaseFields`, `baseItem`), which each piece chooses through `BaseItemInput`;
  - Wirkungen: effects as templates per kind (`itemParts.ts`); effects with a condition or formula are kept as stored and can only be removed; granted features through the shared `FeatureGrantRow` of `modules/features` (parameters of the feature found by `GET …/catalog/features?assetId=`); spells;
  - Beschreibung;
  - Verknüpfungen.
- `itemEditing.ts`: one flat form for every category, numbers as text, the request derived from it, so a changed category or magic switched off empties the old values; checks mirror the backend's at the field; a taken code is 409 `codeTaken`.

## Open

- Instances (exemplars, "give") wait for characters/locations.
