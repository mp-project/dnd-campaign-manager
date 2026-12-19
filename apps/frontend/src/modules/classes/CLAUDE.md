# classes (frontend module)

Classes (`CLASS`) of the compendium; the module also holds the subclasses UI (`SUBCLASS`, no frontend module of its own). Follows the list page, view, editor and rule content patterns in `apps/frontend/CLAUDE.md` (Content module patterns). The feature editor is described in `modules/features/CLAUDE.md`.

## Pages and list

- GM/editors `/k/<campaign>/kompendium/klassen`, players `…/spiel/kompendium/klassen`.
- Menu: view, pin, release/withdraw, copy with subclasses as own draft via `POST …/catalog/classes/:id/fork`, archive with undo, restore under "Archiviert"; "Bearbeiten" in the menu and the dialog; a copy opens its editor.
- `ListToolbar` filters: hit die, primary ability, spellcasting, source (several values each).
- Columns: name (cover or classes icon), hit die, primary ability, saving throws (only from `2xl`), spellcasting, source.

## View

- `ClassContent` (dialog `…/:class`, peeks and pinned windows of `CLASS`):
  - cover, source, spellcasting badge, summary;
  - tiles: hit die, hit points, primary ability, saving throws;
  - proficiencies (starting class and as another class), starting equipment;
  - the class table: proficiency bonus from the ruleset, features by current name, the subclass at its level, the class's own columns;
  - spellcasting with its table (columns only where a level has a value);
  - choices, multiclassing, subclasses (`GET …/catalog/classes/:id/subclasses`), description.
- Texts in `format.ts` (`useClassFormat`).
- Armor and weapon training codes (`light` … `shield`, `simple`, `martial`) are `ARMOR_TRAININGS`/`WEAPON_TRAININGS` in `@/core/rules/vocabulary` (`rules.armor`, `rules.weapon`).

## Editor

- Own classes: `…/neu`, `…/:class/bearbeiten`.
- Sections:
  - Grunddaten: hit die, hit points, highest level, subclass level, primary abilities;
  - Bild;
  - Übungen: starting class or another class, fixed or a choice; tools as items;
  - Startausrüstung: options of items, money or both; an entry is a named item or a pick by item/tool category, "oder" makes it an alternative to the one before;
  - Klassentabelle: own columns (number, bonus, die, distance, text), values in a level grid;
  - Merkmale: `FeatureGrantRow` with level and "only when a choice picks it"; parameters also from a column (`tracks`) or the class level (`classLevels`);
  - Wahlen: the subclass choice is made by the class itself at its subclass level; a choice belongs to a feature and then takes its level; its number is fixed or comes from a whole-number column (`countTrackKey`); own options and/or compendium content of the kinds its type allows;
  - Zauberwirken: kind, ability, preparation, spell list, rituals, multiclass share; the spell table with the columns the class uses;
  - Mehrere Klassen, Beschreibung, Verknüpfungen.
- `classEditing.ts` + `classParts.ts`: one flat form; a change to one definition part or level setting sends all of them; checks mirror the DTO's refinements and `validateClassDefinition` at the field.
- The sections Klassentabelle, Merkmale, Wahlen and Zauberwirken are generic over `SectionForm` (`classParts.ts`, prop `firstLevel`; Zauberwirken takes `kinds`, `THIRD` for subclasses) and serve the subclass editor too.

## Subclasses

- Managed in the class dialog (`ClassContent` with `subclassEditTo`, also for global classes). Own ones: add, edit, a switch "Aktiv" (deactivated ones stay in place, dimmed), delete with confirmation; a delete refused while used or linked then offers "Deaktivieren".
- A name opens `SubclassContent` (view of `SUBCLASS`): class and level, a table by level with features, spells and own columns, spellcasting, choices.
- Written in their own `EditorDrawer` (`…/:class/unterklassen/neu`, `…/:class/unterklassen/:subclass/bearbeiten`, back to the class dialog).
  - Sections: Grunddaten, Bild, Tabelle, Merkmale, Wahlen, Zauberwirken (only for a class without spellcasting), Zauber (`spellGrants`), Beschreibung, Verknüpfungen.
  - `subclassEditing.ts`: levels from the class's subclass level to its highest, levels sent only where something is granted.

## Realtime

- Changes of classes and subclasses send realtime `classes` to the members (no ids); every classes query sits below `campaignKey(…, "classes")`.
