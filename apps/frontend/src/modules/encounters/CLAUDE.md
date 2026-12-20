# encounters (frontend module)

Encounters of a campaign. Follows the list page, view, editor and story content patterns in `apps/frontend/CLAUDE.md` (Content module patterns).

## Pages

- GM/editors `/k/<campaign>/abenteuer/encounter` (after "Quests"), players `/k/<campaign>/spiel/encounter` (the frame of those shared with them).
- Table: picture, difficulty, opponents, reward, visibility.
- Menu beyond the pattern: duplicate (opens the copy's editor) and the states (`useEncounterStateChange`: toast with booked/withdrawn reputation and undo).

## View

- `EncounterContent` (dialog `…/:encounter`, peeks, pinned windows):
  - the difficulty scale (`EncounterDifficultyMeter`, `difficultyScale` in `model.ts`, words per method `encounters.difficulty.<DMG_2014|DMG_2024>.*`);
  - opponents with challenge and experience read from the campaign's monsters, persons by side, phases, checks, reward;
  - the battle map (picture of role `BATTLEMAP` + SVG grid, `BattlemapView`).
- Places, persons and monsters list their encounters (`InvolvedEncounters` in `ContentAppearances` of `modules/content-frame`).
- Settings tab „Gruppe“ (`PartyTab`) sets the campaign's `party`.

## Editor

- `…/neu`, `…/:encounter/bearbeiten`. Sections:
  - Grunddaten;
  - Sichtbarkeit (the share);
  - Ort & Auslöser;
  - Gegner & Schwierigkeit: monsters with count, their experience summed, own group starting from the campaign's, set difficulty;
  - Personen (side);
  - Ablauf & Proben: phases moved up and down; checks with skill, ability (a skill fills its own), DC, note;
  - Battlemap (`BattlemapPlanner`):
    - the picture through `CoverPicker` `role="BATTLEMAP"`, saved at once; the grid is saved with the form;
    - presets fine 32 / medium 24 / coarse 18 cells across or free, offsets in percent of a cell (the API takes fractions), colour, opacity, shown or not;
    - a preview on `PanZoomCanvas` always draws the grid with a sample cell and a two-cell scale; `gridCells` counts whole cells; the grid layer `BattlemapGrid` is shared with the view;
  - Belohnung: experience from the monsters or own, coins and item quantities as numbers or dice (`@/core/rules/quantity`, shared with monster loot; `W` typed becomes `d`), reputation on victory/defeat;
  - Texte, Bild, Verknüpfungen, Verlauf.
- `encounterEditing.ts`: the reward is sent as one part, the group always whole.
- State and outcome never change in the editor.
