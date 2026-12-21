# monsters (frontend module)

Monsters (`MONSTER`). Follows the list page, view, editor and story content patterns in `apps/frontend/CLAUDE.md` (Content module patterns). The stat block view and its editor sections live in `modules/actors`.

## Pages and list

- GM/editors `/k/<campaign>/welt/monster` (after "Fraktionen" in "Welt"), players `/k/<campaign>/spiel/monster` (the monsters shared with them, as far as their knowledge level tells).
- A table with picture (cover, else the monster sign, `MonsterImage`), name, epithet, summary, habitats, creature type with size, challenge rating with experience, armor class and hit points (full view), visibility (the share) with the knowledge level.
- Filters: creature type, challenge range (`CHALLENGE_RANGES`), habitat, knowledge, visibility, "Archiviert"; what a player doesn't know never matches a filter on it.
- Sort by name, challenge rating (highest first), last change.
- Menu: view, pin, "Duplizieren" (opens the copy's editor), archive with undo, restore.
- Realtime `monsters` and `content-shares` reload its queries (`campaignKey(…, "monsters")`).

## View

- `MonsterContent` (dialog `…/:monster`, peeks and pinned windows of `MONSTER`): picture, epithet, type/challenge/knowledge badges, habitats, summary; then
  - the full view's stat block (`MonsterStatBlock`): type line, tiles armor class, hit points with formula, speed, initiative, abilities with modifiers, saving throws, skills, defenses, senses with passive perception, languages, challenge with proficiency bonus;
  - `MonsterTraits` grouped by kind with attacks, recharge, uses, legendary intro and costs;
  - description, loot, GM notes.
- Texts in `format.ts` (`useMonsterFormat`).
- Players see "Was ihr wisst": from `KNOWN` alignment, challenge, habitats, languages; at `FULL` the revealed areas; the rest named as not yet known.
- Sizes, creature types and alignments are `CREATURE_SIZES`/`CREATURE_TYPES`/`ALIGNMENTS` in `@/core/rules/vocabulary` (`rules.size`, `rules.creatureType`, `rules.alignment`).

## Editor

- `…/neu`, `…/:monster/bearbeiten`.
- Sections:
  - Grunddaten: challenge rating, experience override, habitats, status;
  - Sichtbarkeit: the share, knowledge level, revealed areas, what players see;
  - Grundwerte, Fertigkeiten & Sinne, Eigenschaften & Aktionen (stat block);
  - Beute;
  - texts, Bild, Verknüpfungen, Verlauf.
- `monsterEditing.ts`: only changed fields and stat block parts, with the monster's, asset's and stat block's versions.
