# storylines (backend module)

The game master's plot plans: `STORYLINE` and its scenes `STORYLINE_SECTION` (`storyline_sections`), `src/modules/storylines`. Follows the story pattern, "STORY but never shared", in `apps/backend/CLAUDE.md` (Module patterns): GM/editors only, no player view yet.

## Storyline

- Routes under `/campaigns/:campaignId/storylines` (CRUD, archive/restore, `usages`).
- Fields:
  - `structure` (`LINEAR`, `BRANCHING`)
  - game `state` (`PLANNED`, `RUNNING`, `COMPLETED`, `ABANDONED`), set freely beside the asset status; playthrough comes with sessions
  - `description` (Markdown), `gmNotes`
  - `acts` (jsonb rows `key`, `title`, `summary`)
  - `routes` (jsonb, story paths: `key`, `name`, `color` of `STORYLINE_ROUTE_COLORS`, `description`; at most 12)
  - `connections` (jsonb, one field: `key`, `fromSectionId` → `toSectionId`, `outcomeKeys` of the first scene, `note`, `routeKey` (a route of the storyline, `ROUTE_MISSING`), `condition`)

## Conditions

- `domain/StorylineCondition.ts`: recursive, OpenAPI component `StorylineCondition`, at most 4 deep, evaluated at the game table (`evaluateCondition`).
- Kinds:
  - `ALL`/`ANY` of 1..20, `NOT`
  - `OUTCOME` (a scene of the storyline ended with one of its outcomes)
  - `SECTION_PLAYED`
  - `FLAG` (a story flag of `campaign-state`)
  - `QUEST_STATE` (a quest in one of the states)
  - `REPUTATION_TIER` (faction, person or place at least at a tier)
- Scenes a condition names must be active scenes of the storyline (`CONDITION_SECTION_MISSING`/`_ARCHIVED`, `OUTCOME_MISSING`). Such a scene can't leave: `sectionConnected` with `connectionKeys` and `sectionIds` of scenes whose variant or entry condition names it. Scenes' conditions are checked in the graph check like ways'.
- Flags, quests and subjects named anew in a write must exist (`FLAG_MISSING`, `REFERENCE_MISSING`/`_ARCHIVED`); flags are share-locked until commit. They are no references, so quests and subjects stay archivable and stay named.

## Scenes

- Own assets under `…/:storylineId/sections`; the list of the campaign's scenes is at `…/storylines/sections` with `assetId`/`involvedAssetId` (variants' steps too).
- `kind`:
  - `START` (at most one active)
  - `SCENE`
  - `END`: with `endKind` `GOOD`/`BITTER`/`BAD`/`OPEN` and `epilogue`, no outcomes, no way on; optional `nextStorylineAssetId`, the storyline the story goes on in: another storyline of the campaign, not archived when named anew (`NEXT_STORYLINE_SELF`/`REFERENCE_MISSING`/`_ARCHIVED`), no reference
  - `SIDE` (side scene): part of an act, on no way (`CONNECTION_SIDE`), optional `entryCondition` (a condition like a way's) and `repeatable`; beside the line in a linear storyline
  - Only side scenes have entry condition and `repeatable`, only ends a next storyline, else 400.
- Other fields: `actKey`, `locationAssetId`, `description`, `readAloud`, `gmNotes`, `outcomes` (rows `key`, `label`).
- `variants` (at most 10, in order of priority): `key`, `label`, `condition` (null: never counts yet), and `readAloud`, `description`, `gmNotes`, `steps` of their own (null = like the scene). The first whose condition holds counts at the table; outcomes, ways and effects are the scene's.
- `steps` (type, duration, place, person, encounter): content named anew must be active content of the campaign of the right kind (`REFERENCE_MISSING`/`REFERENCE_ARCHIVED`); no references.
- `effects` (suggestions taken over one by one at the game table, at most 20): `key`, `outcomeKey`, `note`, and one of
  - `FLAG` (`flagId`, `set`)
  - `QUEST_STATE` (`questAssetId`, `state`)
  - `REPUTATION` (`subjectAssetId`, `delta` ±1..100)
  - `ITEM` (`itemAssetId`, `quantity`)
  - `outcomeKey` is an outcome of the scene or null = at every one; ends only null. Wrong: 400 on create, else `EFFECT_OUTCOME_MISSING` in the graph check, also when an outcome an effect names is removed.
  - Flags, quests and subjects named anew must exist like a condition's. Items are references `SUGGESTED_ITEM` the campaign may use (checked in `verify`, `usesContent`, so they stay in use; `REFERENCE_MISSING`/`REFERENCE_UNAVAILABLE`).

## Graph check

- Runs at the end of every action touching storyline or scene (`verifyGraph`); cycles are allowed.
- Issue codes: `CONNECTION_SECTION_MISSING`/`_ARCHIVED`, `CONNECTION_FROM_END`, `OUTCOME_MISSING` (an outcome a connection starts from can't be removed), `ACT_MISSING`, `START_TWICE`, `LINEAR_OUTCOMES`/`LINEAR_CONNECTIONS`.

## Locks, archiving, purge

- Every write of a storyline or of one of its scenes locks the storyline row for update (scene positions share-lock it), always before assets, so two scenes saved at once are checked one after the other.
- Archiving a storyline archives its active scenes (`archivedWithStoryline`); restoring brings exactly those back.
- Removing an act moves the storyline's archived scenes in it out of acts (so they stay restorable).
- A scene archives alone only without connections (409 `sectionConnected` with `connectionKeys`) and not while its storyline is archived (`STORYLINE_ARCHIVED`).
- `POST …/sections/:sectionId/purge` deletes a scene for good while nothing connects, uses or links it (also no archived scene's variant or entry condition naming it).

## Canvas positions

- `PUT …/:storylineId/positions` (`storylines.update`): body `view` `BOARD`/`FOCUS` + `positions` `[{ sectionId, x, y }]` ≤ 300, world coordinates.
- Upserts rows of the untracked `storyline_section_positions` (one per scene and view, last write wins, no versions).
- Scenes of other storylines 404, archived storyline 409.
- Logs `storyline.positionsSaved`, sends `storylines`; purging a scene drops its rows.

## Answers

- A storyline answers:
  - its scenes (summaries with `variantCount`, `hasEntryCondition`, `repeatable`, `nextStorylineAssetId`)
  - `followsFrom` (ends of other storylines, neither archived, leading into it)
  - `references` (named content by current name, also what conditions name)
  - `routes`
  - the full storyline `positions` (`{ BOARD: [...], FOCUS: [...] }`)
- A scene answers its `effects`, `variants` (with `readAloudHtml`/`descriptionHtml`), `entryCondition` and `connections` `outgoing`/`incoming` (with `condition`, `routeKey`).

## Other modules and realtime

- `STORYLINES_MODULE_DEPENDENCIES` gives the game table a storyline as played (`playedGraphOf`, `playableSectionId`); `evaluateCondition` checks a condition against the game's state with three values and a reason per single condition.
- Registers a flag usage with `campaign-state`: non-archived storylines whose conditions or non-archived scenes' effects, variant or entry conditions name the flag.
- Changes send `storylines` to GMs/editors (`PublishStorylineChangesHandler`, also for names of places, persons, encounters, quests, factions, items).
