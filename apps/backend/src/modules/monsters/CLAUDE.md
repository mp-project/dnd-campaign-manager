# monsters (backend module)

Monsters of a campaign (`MONSTER`, "Monster" in the UI; `src/modules/monsters`) under `/campaigns/:campaignId/monsters`. Follows the story pattern in `apps/backend/CLAUDE.md` (Module patterns), `STORY` like persons; the row also holds `actor_id` (the stat block).

## Routes beyond the pattern

- `POST …/:monsterId/duplicate` with an optional name: a copy with stat block, loot and pictures, no share/tags/links, not `sourceRef`.
- Create takes `statBlock`; update takes `statBlock` with the parts that change and its `expectedVersion`; answers carry `statBlock` with `version` and `derived`.

## Fields

- `challengeRating` (`0`, `1/8` … `30`), `experiencePoints` (override; answers carry the effective `experience`).
- `habitats`, `epithet`, `description` (Markdown), `gmNotes`.
- `loot`: items of the compendium with `quantity` (number or dice like `2d6 x 10`) and `chance` 1..100, coins per currency as such an expression. Items are `LOOT` references the campaign may use, checked in `verify`, so they stay in use; rolling comes with the game table.
- `sourceRef` (set only by the later import).
- `knowledge` (`APPEARANCE`, `KNOWN`, `FULL`) and `revealedSections` (`ARMOR_CLASS`, `DEFENSES`, `SPEEDS_SENSES`, `TRAITS`, `ACTIONS`).

## Player view

- Always: name, summary, epithet, description, size and type.
- From `KNOWN`: alignment, challenge rating, habitats, languages.
- At `FULL`: the revealed areas of the stat block.
- Never: hit points, ability scores, loot or GM notes.

## Published and realtime

- `MonstersModuleDependencies.service.experienceOf` gives the experience monsters are worth (encounters).
- Changes send `monsters` over realtime (`PublishMonsterChangesHandler`, also for the stat block and loot items' names).
