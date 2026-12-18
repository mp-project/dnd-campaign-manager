# encounters (backend module)

Encounters of a campaign (`ENCOUNTER`; `src/modules/encounters`) under `/campaigns/:campaignId/encounters`. Follows the story pattern in `apps/backend/CLAUDE.md` (Module patterns), `STORY` like quests.

## Routes beyond the pattern

- `POST …/:encounterId/duplicate` with an optional name: a planned copy with its pictures, no share/tags/links.
- `POST …/:encounterId/state` (`expectedVersion` strict, `outcome` exactly with `COMPLETED`): the only way `state`/`outcome` change; not undone through the history.
  - A victory or defeat books the reward's reputation (`applySource`, source `ENCOUNTER`, `sourceKey` the outcome), leaving it takes it back; answer `reputation` like quests.
- `GET …/encounters?involvedAssetId=` lists those at a place or with a person or monster (players never by monster).

## Fields

- `type` (`COMBAT`, `PUZZLE`, `SOCIAL`, `EXPLORATION`, `EVENT`, `MIXED`).
- `state` (`PLANNED`, `ACTIVE`, `COMPLETED`, `DISCARDED`) with `outcome` (`VICTORY`, `DEFEAT`, `ESCAPE`, `OTHER`, set exactly while completed).
- `locationAssetId` (an active place), `opposingAlignment`.
- `triggerTiming` (`ON_ENTER_LOCATION`, `TIME_OF_DAY`, `MANUAL`, `QUEST_CONDITION`) with `triggerText` (structured conditions come with storylines).
- `description` (Markdown), `gmNotes`.
- `phases` and `challenges` (jsonb rows with `key`; a challenge names an ability and/or skill code with a `dc`, or only a note).
- `monsters`: active monsters of the campaign with `count`, references `OPPONENT`, so they stay unarchivable while used; checked again in `verify`.
- `npcs`: active persons with `side` `ALLY`/`ENEMY`/`NEUTRAL`, no references. Place and persons are checked only when named anew, so an encounter and its copies keep naming what was archived since.
- `rewards`:
  - `experienceFromMonsters` or `experience`;
  - coins per currency and items with quantity as numbers or dice (`quantityDto` of `#core/rules/quantity`, shared with monster loot);
  - items are references `REWARD` the campaign may use;
  - `other`, `reputation` per subject with `victory`/`defeat`.
- `battlemap`: the grid over the picture of role `BATTLEMAP`, renderer-neutral: `cellsAcross` over the picture's width, one cell 5 feet, `offsetX`/`offsetY` as a fraction of a cell, `showGrid`, `color` `LIGHT`/`DARK`, `opacity` percent; who sees the picture is its media visibility.
- `difficultyOverride` and an own group (`partySize` + `partyLevel`, both or neither, else the campaign's `party` setting).

## Difficulty

- The full view computes `difficulty` on reading (`#core/rules/encounterDifficulty`, pure) and `rewardExperience`:
  - `DMG_2014` for rulesets before 2024 with multiplier and thresholds easy/medium/hard/deadly (below: `TRIVIAL`);
  - `DMG_2024` with the budgets low/moderate/high on one scale `EASY`/`MEDIUM`/`HARD`, beyond high `DEADLY`;
  - the monsters' experience from `MonstersModuleDependencies`;
  - `difficulty` is the override or the rating.

## Player view

- Its frame: name, type, state/outcome, summary, description, place and persons only when they read them, the grid.
- Never monsters, phases, challenges, reward, difficulty, notes, sides.

## Realtime

- Changes send `encounters` over realtime (`PublishEncounterChangesHandler`, also for names of named content and monster rows).
