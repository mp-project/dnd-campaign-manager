# characters (frontend module)

Player characters: the game master's overview, the players' group page, the sheet with its tabs, the wizard for a new one, the build editor, live state, spells, inventory and progress. Follows the list page and view patterns in `apps/frontend/CLAUDE.md` (Content module patterns); the editors are the wizard and the build editor.

Queries sit below `campaignKey(…, "characters")`, reloaded by realtime `characters`, `campaign-settings` and the rule modules' resources.

## GM/editors: `/k/<campaign>/charaktere` (section "play")

- Above the table: the numbers (players, characters, average level) and "Teilnehmende Spieler":
  - a `PlayerCard` per member with their characters;
  - "Charakter zuweisen" through `AssignCharacterDialog` (`playerId` with both versions, also "Kein Spieler");
  - "Spieler einladen" in the section's head opens the invite drawer below the list (`…/charaktere/einladen`); the menu of a character without player has "Für diesen Charakter einladen" with `?charakter=<short id>`.
- Table: name, player, classes with levels, species by the glossary term, level; filter player, "Archiviert"; menu view, build, archive with undo, restore.
- "Gruppe rasten lassen" (`GroupRestDialog`).
- "Erfahrung vergeben"/"Meilenstein vergeben" by mode (`GroupProgressDialog`: split or each, characters to choose; `?ep=` opens it prefilled).

## Players: group and own character

- "Gruppe" `/k/<campaign>/spiel/charaktere` (`GroupView`):
  - numbers, then a table with a player per row group and their characters (portrait, classes with level, species), the signed-in player first; cards on mobile; "Spielleitung" beside it; characters without player are left out;
  - an own character opens its sheet, a fellow player's its short view `CharacterContent` through `useContentOpener`.
- `CharacterContent` is also the view of `PLAYER_CHARACTER` for mentions and pinned windows, with "Charakterbogen öffnen" for whoever gets the whole sheet.
- "Mein Charakter" `…/spiel/charakter` (`MyCharacterView`): on to the sheet of the own character last opened in this browser (`myCharacter.ts`, `localStorage`), else the first by name; without one a note with "Charakter erstellen".
- On an own sheet the head switches between several own characters (tab kept); on phones the switcher sits on its own line below the head.
- `CharacterDock`: the own character as a bar (armor class, hit points, sheet, a slot for more) on the players' board; `currentOwnCharacter` picks it like "Mein Charakter".
- Other players' characters show the group view (search hits still open that page).

## Portraits

- The character asset's cover (`CharacterPortrait`, `useCharacterPortraits`, which also serves the pictures of items and spells on the sheet; initials from `@/core/ui/initials` otherwise) in table, cards and the sheet's head, where whoever may change the character changes it (`CoverPicker` in a dialog).

## Sheet `…/:character`

`CharacterBanner` is its head, and `compact` that of the pages at the game table: navy with the glow and layered drawing (`LayeredDrawing`) of the first class (`classLook.ts`, by the class code in `progress.classes`, tokens `--color-class-*`; a copy `wizard-2` keeps its source's, other classes the mountains), portrait, names, level seal with the experience ring (`CharacterProgress`), actions.

The look, kept for new parts: `SheetHeading` (icon, title, gold line), `card`s with a picture or icon tile per entry, `ValueEmblem` (armor class on a shield, the other combat values on navy fields with their gold sign), `UseCrystal` for what is used up, `LifeBar` (rail between gold end ornaments, temporary hit points joined at a slant; feels changes from anywhere: shake, lost part, rising number, glow). **Things move only when something changes, never at rest**, except the ward of temporary hit points, whose light keeps drifting.

Two halves, beside each other where there is room (container query), else one below the other. Both also make up the character at the game table (`CharacterSpread`: left and right page), so a change to them shows in both places.

Left, `CharacterCombat`, always in view: `CharacterLiveState` (`LifeBar`) with `SheetCombatValues` in it, `SheetAttacks` (to hit, damage with versatile, range), `SheetResources` (hit dice, feature resources with their recovery, spell and pact slots as crystals; a tap uses one or gives one back), `CharacterRests`.

Right, `CharacterTabPanel` behind the tabs of `sheetTabs`, each with its own URL on the sheet (the bar stays at the top while scrolling from `md`), the first one at the sheet's address:

- **Inventar** (first, also below the build) and **Zauber**: below.
- **Werte** (`SheetValues`): a card per ability with crest, saving throw and its skills; the strongest stands out.
- **Fähigkeiten** (`SheetFeatures`, rules in `sheetFeatures.ts`): open choices leading to the build, issues, features as "Einsetzen" (actions, reactions, anything with a resource) and "Immer aktiv", each with kind and short text, the rules text unfolding in place; proficiencies.
- **Beschreibung** (`SheetDescription`): fields edited in place, GM notes only for GM/editors.
- The build tab `…/aufbau?schritt=`: below.
- Computed values change in the value editor as an own value or back to the computed one (`useValueOverride`).

## Building a character

`useCharacterBuild` (`characterBuild.ts`) holds the edited build for both places below. Every change asks `POST …/preview` (debounced, `keepPreviousData`); the server's `choices` are rendered generically (`BuildChoices` → `ChoiceField`: allocation steppers, a select, checkboxes, compendium picks). Answers go to the choice's `path` and are read from the build as edited (`build.ts`: `answerChoice`, `answersOf`; `pruneAnswers` drops answers no choice asks any more before saving). Shared parts: `BuildClasses`, `BuildFeats` (feats beside the background's; the server checks none of their prerequisites), `BuildAbilities` (standard array, 4d6 drop lowest, free), `WizardSpells` (cantrips and known/spellbook spells from the class list), `WizardSavingThrows`.

### New character: the wizard `…/charaktere/neu` (`CharacterWizardView`)

- A page of its own, one step at a time (`wizardSteps.ts`, `?schritt=` in the address): species, class, background, abilities, feats (only from level 4), spells (only casters), equipment, name (with player for GM/editors), summary. Choices are answered in the step of the part they belong to.
- "Weiter" settles the preview first, then names what is missing and scrolls there. Required: species, class, rolled scores, a name, equipment begun but not complete (the server refuses it). The rest goes on with "Später wählen" and stays marked open in `WizardProgress` and the summary.
- `OptionPicker`: cards with picture from `useBuildOptions` (all pages of the catalog); once chosen only the choice with its features and choices.
- `WizardCharacter` grows beside the step, behind a button in the foot where there is no room. On phones the wizard counts as an open editor (`shell.editorOpened`): the campaign's bars give way.
- Draft in `localStorage` per account and campaign (`characterDraft.ts`, raise `VERSION` when its shape changes): offered when the wizard opens again, taken up at once on a reload, dropped once created. Only if the browser refuses to keep it does leaving ask.
- "Zufallscharakter" (in the head until something is chosen; `RandomCharacterDialog`, `random/generator.ts`): species and class optional, always level 1; fills the whole wizard and opens the summary, nothing is stored before "Charakter erstellen". Every choice is answered from the preview's `choices`, so own content works too; the generator only weighs (class abilities first, suiting species and backgrounds more often, trained equipment, a damaging spell). Names are lists of our own per species code (`random/names.ts`), never taken from books.
- "Aus PDF-Charakterbogen" (in the head, on phones in the first step, until something is chosen) fills the wizard with our filled PDF sheet and opens the summary: `characterTemplate.ts` reads it (`WrittenCharacter`, pure), `characterTemplateImport.ts` matches names with the compendium (only one fitting entry counts; feminine forms, word order, plurals, bundles) and answers choices the sheet decides (variant, subclass, skills, languages).
  - The scores end at the written ones: what the build adds is taken off the base. A different hit point maximum becomes an override, everything else is computed.
  - The rest waits as `CarriedSheet` (`carriedSheet.ts`, in the draft): description, items, coins, experience, hit points, prepared spells go as `carriedOver` with the create request; what is open or lost shows in `WizardCarried`, lost lines go below the backstory. Players without the right to run the inventory or live state get those as lines.
- Equipment (`WizardEquipment`, rules in `startingEquipment.ts`): options of the starting class and of the background as `RadioCard`s, alternatives as a select, picks through `ContentReferenceInput` or the background's offered items; another class or background starts it anew.

### Stored character: `CharacterBuildEditor`

- "Charakter anpassen" (`…/aufbau?schritt=`): the content window (`EditorDrawer window`) beside the sheet, as for the lists; like every tab its route names the page (`meta.page`), so the sheet stays still behind it, its sections in free order, with one section "Wahlen" for all choices. A player's stored character is capped at its level (new levels only through the level-up).

## Live state

- `CharacterLiveState`:
  - hit points with an amount and Schaden/Heilen/Temporär; temporary ones go first on damage (server) and don't add up, the higher value counts (a lower one only through the value editor); "Rückgängig" in the toast through `ADJUST_HIT_POINTS` by what the change did (`hitPointChange` of the answer, `hitPointsBack`; none when nothing changed); the damage form is hidden for the dead;
  - hit points set in the value editor;
  - death saves while down; conditions as badges with a menu to add; exhaustion; inspiration (players only use it);
  - Kurze/Lange Rast (`CharacterRests`) through `RestDialog`: hit dice per die, rolled by the server or typed with "Selbst gewürfelt";
  - concentration with "Beenden".
- `useCharacterState` (`stateEditing.ts`) sends commands one at a time and puts the answer's state into the cached sheet. `canChange` mirrors the API: archived, read-only campaign, the player right from `settingsQuery`.
- Conditions and exhaustion explain themselves through `ConditionInfo` (`ruleset`).

## Spells: tab `…/:character/zauber` (only for casters)

- `SheetSpells`, rules in `spellBook.ts`: per casting class ability, DC, attack and prepared count; spells by level (spellbook spells and, for whole-list casters, the class list via `classSpellsQuery` with a "vorbereitet" box); feat spells apart; the spells of items ("Aus Gegenständen").
- "Zauber wählen" leads to the build's spells step; a note names missing cantrips, known spells or an empty spellbook (`missingSpells`).
- "Wirken" opens `CastSpellDialog`: slots left of at least the spell's level, pact, ritual; what the spell does at that level through `POST …/catalog/spells/:id/resolve`, nothing rolled.

## Inventory: the sheet's first tab

- `SheetInventory`; `inventoryEditing.ts` `useCharacterInventory`: answers replace the cached sheet, `canChange` mirrors the API with `manageInventory`.
- The purse: value editor with the amounts now, sent as deltas through the live state.
- Carried weight against the capacity, in the campaign's unit (`useWeight`).
- Items with quantity, weight, charges, badges (unidentified, magical, attuned), apart by at hand ("Griffbereit", with the place as badge; a worn item stays with the worn ones), worn ("Ausgerüstet") and in the pack, a button to put them on or off, and a menu: keep at hand/put away, attune, use/set charges, quantity, rename, give via the value editor, identify for GM/editors, remove with confirmation.
- "Gegenstand hinzufügen" picks an item of the compendium (`ContentReferenceInput`); a magic weapon or armor with an open base (`choosesBase`) also asks for its base (`BaseItemInput` of `items`), which may stay open ("Grundlage offen") and is chosen or changed from the menu.

## Progress

- Below the live state `CharacterProgress` shows level with experience towards the next level (bar) or the released milestone.
- "Erfahrung vergeben" (GM/editors, value editor, signed).
- "Stufe aufsteigen" (`LevelUpDialog`): which class or a new one, hit points fixed/rolled/typed by the setting, how many new choices; the toast leads to the build's choices.
- `progressEditing.ts`: `useCharacterProgress`, `levelUpErrorKey`.
- Finished encounters (victory) and completed quests with reward experience offer "EP verteilen" in a toast (`useOfferExperience`).

## Settings tabs

- Spielerrechte has "Spielstand eigener Charaktere führen" and "Inventar eigener Charaktere führen".
- „Fortschritt“ (`ProgressionTab`) sets mode and rolling.
