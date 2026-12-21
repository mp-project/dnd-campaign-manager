# spells (frontend module)

Spells (`SPELL`) and spell lists (`SPELL_LIST`) of the compendium. Follows the list page, view, editor and rule content patterns in `apps/frontend/CLAUDE.md` (Content module patterns).

## Spells: pages and list

- GM/editors `/k/<campaign>/kompendium/zauber`, players `…/spiel/kompendium/zauber`; ordered by level, then code.
- Menu as for items; the copy goes through `POST …/catalog/spells/:id/fork` (next free code, pictures kept).
- `ListToolbar` filters: level, school, spell list, ritual, concentration, source.
  - `level`/`school`/`list` take several (repeated) values via `valueListQueryDto`; `list` at most 20.
  - `list` also works on the campaign's own list, so it filters "Archiviert" too.
- Columns: name (cover or school icon), level, school, casting time (+ R), range, duration (+ K), spell lists (only from `2xl`), source.
  - List entries carry `lists`: readable lists by entry or named by the spell.

## Spell view

- `SpellDialog` (`…/:spell`): cover, level · school, badges, summary, tiles (casting time, range, components, duration), details (materials, requirements, targets with area, lists from `GET …/lists`), description, higher levels, own sections.
- Texts of values in `format.ts` (`useSpellFormat`).
- `SpellWorkings` shows effects, choices and tracks no effect shows in the dialog (players too).

## Spell editor

- Own spells: `…/neu`, `…/:spell/bearbeiten`.
- Sections: Grunddaten, Bild, Wirken, Komponenten, Ziele, Wirkungen, Skalierung, Wahlen, Zauberlisten, Beschreibung, Verknüpfungen.
  - Zauberlisten (`spellListIds`): lists the spell names itself; lists holding it as entry are named, changed at the list.
- `spellEditing.ts`: one flat form, the request derived from it so values that no longer apply (trigger without reaction, distance without `DISTANCE`, cost-less consumption …) are emptied; checks mirror the DB constraints at the field; a taken code is 409 `codeTaken`.
- Sections Wirkungen, Skalierung, Wahlen (`spellParts.ts`):
  - effects as templates with target, resolution (attack, saving throw with outcome, none) and riders (`dependsOnEffectKeys`);
  - damage/healing dice grow per slot level above (`slot.above`) or come from a `DIE` scaling track (`dice.ref` `scale.<key>`, cantrips), plus `caster.modifier`;
  - effects with a condition or another formula and `ASSET` choices are kept as stored and can only be removed;
  - a target an effect names can't be removed.

## Spell lists

- Tab „Zauberlisten“ (`TabNav` with own URL, `SpellsTabs`): `…/kompendium/zauber/listen` (players `…/spiel/kompendium/zauber/listen`).
- Source filter incl. "Archiviert"; number of spells for GM/editors; menu edit, release/withdraw, archive with undo, restore.
- `SpellListDialog` (`…/listen/:list`): description and the readable spells (`GET …/catalog/spell-lists/:id/spells`), each opening its spell dialog.
- Own lists in an `EditorDrawer` (`…/listen/neu`, `…/listen/:list/bearbeiten`; `spellListEditing.ts`): Grunddaten, Zauber (`spellIds` are asset ids, added via `ContentReferenceInput`), Beschreibung, Verknüpfungen.

## Realtime

- Changes of spells and lists send realtime `spells` to the members (`PublishSpellChangesHandler`, no ids); every spells query sits below `campaignKey(…, "spells")`.
