# characters (backend module)

Player characters: `PLAYER_CHARACTER`, kind `AUTHORED`, `src/modules/characters`, tracked `character` (history groups: ability method + abilities; species, background, classes, feats). Follows the content module pattern in `apps/backend/CLAUDE.md` (Module patterns): routes under `/campaigns/:campaignId/characters` (CRUD, archive/restore, `usages`; list filters `playerId`, `assetId`, `archived`).

## Build

- Build columns (jsonb):
  - `species` (asset, variant, answers)
  - `background`
  - `classes` (`key`, class asset, `level`, subclass, answers per choice)
  - `feats`
  - `abilities` (typed base scores, `abilityMethod` `STANDARD`/`ROLLED`/`FREE`)
  - `overrides` (any computed value)
- Description fields: `alignment`, age, height, weight, appearance, personality, ideals, bonds, flaws, backstory, `gmNotes`.
- Parts a write changes are strict: sources named anew must be readable in the catalog and active (else 404/409 `NOT_ACTIVE`), wrong answers are 409 with paths under the part.
- Unchanged stored parts resolve leniently and report `issues`, so a later rule change never breaks reading.
- Sources are references (`usesContent`), so active characters keep them from being archived.
- Unanswered choices never block saving (too few answers are `open`, the selection services' `answersOpen`); too many or unknown answers are 409.

## Rights

- Members create. A player's character is always their own (naming another player 403 `assignPlayer`); GM/editors assign any player (409 `notPlayer` otherwise) or none.
- The author is `playerId ?? createdBy` (`ContentTypeDefinition.authorOf`), so the player changes, archives and restores their own character, GM/editors every one.
- Only GM/editors write `gmNotes` (403 `gmNotes`, players read `null`).
- Reading:
  - owner, GM/editors, admins get `view: "FULL"` with `computed` and `choices`
  - other players get `view: "GROUP"` (name, summary, player, species, classes with level, `named`)
- The character's player reads what it uses (visibility provider `ownCharacters`, `CharactersService.assignedContentIds`): its sources, the `FEATURE`/`SPELL` targets of their references, the spells and items its features give or offer, and items it holds identified for the player via `ItemInstancesService.identifiedHeldItemIds` (unidentified ones stay unknown). So an unreleased class the game master assigned names itself and opens for its player, in `READ` and `CATALOG` alike.
- History: the owning player reads it and undoes their own changes (`ownedByPlayer`, `gmNotes` hidden); restoring a version is the GM's.

## Sheet and choices

- `computed` comes from `CharacterSheetService.resolve`:
  - rule modules' selection services (`ClassSelectionService`, subclasses' `selectionPartOf`, species/background/feat `selection` with `collect` and `stored`)
  - effects through `FeaturesService.evaluateEffects`
  - replacements (`REPLACE` grants) of any source (class, subclass, background, feat) take their target's place wherever it comes from, only once the replacement resolves (else the target stays)
  - feat answers (`featAnswersOf`): ability increases up to their highest score, proficiencies, spells
  - bonuses on attacks and damage (`attack`, `attack.melee`, `attack.ranged`, same for `damage`) go into `attacks`, `spell.dc`/`spell.attack` into the castings, `ac.armored` counts in worn armor only, `ac.unarmored` (base value) and `speed.unarmored` only without it, `check.unproficient`/`check.<ability>.unproficient` on skills without proficiency
  - a feature's or item's `MODIFIER` on an ability score may carry `maximumScore` (totals `cappedModifiers`): applied with the feats' increases, lower caps first
  - features read the computed ability scores: a build raising its scores is resolved a second time with them (`readsAbilityScores`)
  - then the pure `computeSheet`: proficiency bonus from the ruleset's level progression, saving throws, skills (expertise from grants), hit points (first level max, then fixed), hit dice, armor class 10 + DEX, initiative, passive perception, speed, senses (each once, the longest range), size, creature type, features, spellcasting, `issues`; each value `{ value, computed, overridden }`
- `choices` (`CharacterChoicesService`): every choice of the build, also those inside granted features, with `kind`, `path` into the build where its answer goes, options, `minimum`/`maximum`, `allocation` for ability increases, `selected`, `open`. A feat choice that depends on another appears once that one is answered, with the options its answer offers (`offeredOptions`); `resets` names the answers the frontend empties with a change.
- The sheet also carries `spellSlots` (`domain/SpellSlots.ts`: one casting takes its class table, several add their multiclass shares to a caster level looked up in the ruleset's slot progression, pact magic apart) and the ruleset's `editionYear`.
- `POST …/characters/preview` (`characters.create`, `READS_ONLY`) computes a build without storing it and answers `named`, `computed`, `choices`. Sources are checked like a write naming them anew; `characterId` previews a change of a character the actor sees whole, else 404.
- Changes send `characters` to the members (`PublishCharacterChangesHandler`, no ids).

## Live state

- `character_states`: one untracked row per character, created with its first change; holds only what was lost or used, never maxima, so a level change leaves nothing behind.
- `POST …/characters/:characterId/state` (`characters.changeState`) takes one command with deltas, applied under the row's lock by the pure `applyStateCommand` (`domain/CharacterState.ts`), never a 412; the maxima come from the sheet resolved before the transaction.
- Commands:
  - `DAMAGE`: through temporary hit points first; at 0 a failed death save; massive damage kills
  - `HEAL` (409 `dead`)
  - `SET_HIT_POINTS`/`SET_TEMP_HIT_POINTS`
  - `ADJUST_HIT_POINTS`: deltas of current and temporary hit points, death saves kept unless back above 0, a dead character not brought back; every answer names its `hitPointChange`
  - `DEATH_SAVE`: natural 20 back to 1, natural 1 twice, the third success stabilizes with the counts reset; 409 `notDying`; a stable character hit starts over at one failure; a character without hit points yet takes no damage
  - `STABILIZE`, `CONDITION`, `EXHAUSTION` 0..6, `INSPIRATION`
  - `USE_RESOURCE`: feature resources `<feature asset id>:<key>` with their recovery
  - `USE_SPELL_SLOT` (`1`..`9`, `PACT`), `USE_HIT_DIE`
  - `SHORT_REST`: hit dice rolled by the server unless `rolls` are sent; SHORT_REST resources and pact slots back
  - `LONG_REST`: by edition (2014 half the hit dice, from 2024 all); exhaustion −1; every resource but MANUAL/NONE and every slot back
- Who: GM/editors/admins change every character; the player their own while `playerRights.changeHitPoints` (default on) allows it (403 `changeHitPoints`, others' 403 `notOwner`); players never grant inspiration (403 `inspirationGrant`); archived characters 409 `characterArchived`.
- `POST …/characters/rest` (`characters.groupRest`, GM/editors) rests every active character (or `characterIds`) in one action, dead ones in `skippedIds`.
- The full view carries `state`: current/max/temp hit points, hit dice, death saves with `dying`/`dead`, conditions, exhaustion, inspiration, resources, spell and pact slots with `spent`. Resources of features an unidentified item grants stay out for its player (here and in state answers, `shownStateLimits`).
- Each change logs `character.stateChanged` (`character.groupRested`) and sends `characters` to the members.

## Spells

- A class's build row keeps `cantrips` and `spells` (asset ids; known spells or the spellbook, refused for classes preparing from their whole list: `SPELLS_NOT_KEPT`).
- Checked against the class's spell list (subclass `ADDED_TO_LIST` grants count as listed), its counts and the highest castable level (`domain/CharacterSpells.ts`); strict only for what a write names anew. Issue codes: `NO_SPELLCASTING`, `TOO_MANY_CANTRIPS`, `TOO_MANY_SPELLS`, `SPELL_LEVEL`, `SPELL_NOT_ON_LIST`, `SOURCE_MISSING`.
- Reported as `SPELL` references (`CONTENT_REFERENCE_INDEX_VERSION` 4).
- Subclass `ALWAYS_PREPARED` grants (`SubclassesService.selectionPartOf` gives `spellGrants`) and feat `SPELL` choices are `GRANTED`: always prepared, outside the class limits.
- Spells features give (`FeaturesService.contentGivenBy`) are `GRANTED` with the feature's origin as source (`SPECIES`, `BACKGROUND`, `CLASS`, …) and no `classKey`; they carry no save DC or attack bonus of their own. The same call adds skills, languages and item proficiencies of features; features of held items don't count there.
- A caster preparing spells without a count in its table (before 2024) prepares its spellcasting modifier plus its share of the class level (`preparedByAbility`).
- `computed.spellcasting` names per casting class `spellListId`, `maxSpellLevel`, counts, `saveDc`, `attackBonus`; `computed.spells` every spell with `origin` (`CANTRIP`/`KNOWN`/`SPELLBOOK`/`GRANTED`).
- Prepared spells and concentration are live state:
  - `PREPARE_SPELL` (`classKey`): 409 `notPreparing` for known casters, `cantrip`, `notInSpellbook`, `preparedLimit`, `notOnList` through `SpellsService.checkSpellAccess` for whole-list casters
  - `CAST_SPELL`: `slot` `1`..`9`/`PACT`, or null for cantrips and rituals; a spellbook ritual needs no preparing; 409 `notCastable`, `slotNeeded`, `slotTooLow`, `noSlot`, `dead` …; a concentration spell replaces the one before
  - `END_CONCENTRATION`
  - Dropping to 0 hit points and a long rest end concentration.

## Inventory

- A character's items are `item_instances` owned by `ACTOR` = its asset (`ItemsModuleDependencies.instances`, tracked `itemInstance`, strict versions).
- `POST …/characters/:characterId/inventory` (`characters.changeInventory`, action `character.addItem`): an item the writer reads in `CATALOG`, so players only released ones.
- `POST …/inventory/:instanceId` (`character.changeItem`): `EQUIP`, `ATTUNE`, `QUANTITY`, `USE_CHARGES`, `SET_CHARGES`, `RENAME`, `BASE` (what a magic weapon or armor with an open base is made of, also `baseItemAssetId` when adding; readable in `CATALOG`), `GIVE` to another character of the campaign (optionally part of a stack), `REMOVE`, `IDENTIFY` (GM/editors: the character's player knows the item; 403 `identify` otherwise).
- Both answer the whole character.
- Who: GM/editors/admins every character, the player their own while `playerRights.manageInventory` allows it (403 `manageInventory`, others' 403 `notOwner`); archived 409 `characterArchived`; another character's item 404.
- The sheet (`CharacterSheetService.resolve` with the owner) resolves held items through `ItemsService.resolve` (`domain/CharacterInventory.ts`, `inventoryValues`):
  - their effects by activation join the features' totals
  - item feature grants become features of source `ITEM`
  - armor class from the best equipped armor (else 10 + DEX) plus the best shield, stealth disadvantage and the heavy armor speed penalty
  - `computed.attacks` (equipped weapons), `computed.itemSpells`, `computed.carrying` (weight against Strength × 15)
  - a Strength or Dexterity changed by items resolves them again
- `inventory` in the full view (`CharacterInventoryService.present`): items a player hasn't identified (not readable in `CATALOG` and no `IDENTIFIED` knowledge) carry no asset id, only the name they know, and their attacks, spells and features are left out.
- Coins are live state: `coins` per currency, command `COINS` with deltas, 409 `notEnoughCoins`/`tooManyCoins`.
- A new character takes `startingEquipment`, created in the create action (pieces of a non-stackable item one instance each), coins into the purse; wrong answers 409 with paths under `startingEquipment`:
  - `class`: option code, `alternatives` per group, `picks` per choice entry, checked by `domain/StartingEquipment.ts` against the starting class's options and the item filters
  - `background`: checked by the background's `equipmentChoice`
- `carriedOver` on create: what a character played elsewhere already has (items with place, worn, attuned as far as allowed; coins, experience, hit points, prepared spells), all in the create action. Players need `manageInventory` for the items (only readable in `CATALOG`) and `changeHitPoints` for the live state; at most 200 rows (409 `tooManyPieces`). Not part of imports.
- Changes of `itemInstance` rows send `characters` too.

## Progress

- Columns `experience` (counter, never below 0) and `milestoneLevel`; the full view carries them and `progress` (`domain/LevelProgress.ts` `levelProgressOf`): `availableLevel` by the ruleset's `experienceThreshold`s or the milestone (never below the level the character has), `nextLevelAt`, `canLevelUp`, the setting's `rollHitPoints`, `classes` with each row's hit die and fixed hit points, so a level-up needs no catalog read.
- `POST …/characters/experience` (`characters.award`, GM/editors): `awards` per character, negative takes back; `inc` per row, so undoing the action takes back exactly its amounts.
- `POST …/characters/milestone`: `level` for `characterIds` or every active character.
- `POST …/characters/:characterId/level-up` (`characters.update`, author rule of the writer):
  - `classes` after it: exactly one row one level higher or a new last row at level 1, else 409 `notOneLevel`
  - `hitPoints` `FIXED`/`ROLL` (server)/`TYPED` (`rollingDisabled`, `rollOutOfRange`)
  - the new level's value goes into that row's `hitPointRolls` (`rollsWithNewLevel`; earlier levels without one take the fixed value), then the build's update runs
- Players raise their own character's total level only up to `availableLevel` (403 `levelNotAvailable`, also on `PATCH`; lowering always allowed) and never change `hitPointRolls` outside the level-up (403 `hitPointRolls`); creating a character is free.
