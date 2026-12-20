# quests (frontend module)

Quests of a campaign. Follows the list page, view, editor and story content patterns in `apps/frontend/CLAUDE.md` (Content module patterns).

## Pages

- GM/editors `/k/<campaign>/abenteuer/quests` (after "Storylines" in "Abenteuer"), players `/k/<campaign>/spiel/quests` (the quests shared with them, player view).
- Table: picture (cover, else the quest sign, `QuestImage`), name, summary, kind and giver (own column only from `2xl`), state with the run of a repeatable quest, goals reached, the reward in short (from `xl`), visibility (the share).
- Filters: kind, state, giver (from the loaded quests), repetition, visibility, "Archiviert". Sort by name, kind, state, last change.
- Menu beyond the pattern: the other states and "Erneut anbieten" (`useQuestStateChange`, `stateChange.ts`): the toast says what was booked or taken back and names subjects without an account; "Rückgängig" goes back to the state before.

## View

- `QuestContent` (dialog `…/:quest`, peeks and pinned windows of `QUEST`):
  - kind/state/run badges, giver, hand-in and place (opening their own views), summary;
  - for GM/editors the state bar (`QuestStateBar`);
  - goals with progress, ticked off right there by those who may change the quest (sending the goals with both versions); hidden ones marked;
  - prerequisites as sentences (full view; `format.ts`, `useQuestFormat`);
  - items by role, the reward (reputation per subject on success/failure only in the full view), description, GM notes.
- Reputation entries booked by a quest name it ("Quest „X“ abgeschlossen", `modules/reputation/source.ts`; in the account's dialog the name opens the quest).
- The views of persons, factions and places list their quests (`InvolvedQuests` in `ContentAppearances` of `modules/content-frame`: what the content has to do with each, its state).
- The campaign overview shows the running ones (`ActiveQuests`: accepted, then offered, at most five, in the GM and player view).

## Editor

- `…/neu`, `…/:quest/bearbeiten` from menu and dialog. Sections:
  - Grunddaten: kind, summary, status, repetition with at most runs;
  - Sichtbarkeit (the share);
  - Questgeber & Ort: `ContentReferenceInput` over persons/factions and places;
  - Ziele: rows with reached/optional/hidden, moved up and down;
  - Voraussetzungen: a row per kind; a kind change empties the row;
  - Gegenstände: item with role;
  - Belohnung: experience, coins per currency, items with quantity, other text, the group's reputation per faction, person or place on success/failure; a note while the campaign keeps no reputation and at subjects without an account;
  - Texte, Bild (`CoverPicker`), Verknüpfungen, Verlauf.
- `questEditing.ts`: the reward is sent as one part; checks by row key (`checkQuest`); the API's index paths mapped onto row keys (`formPathOf`); `REFERENCE_*` at their field.
- State and run never change in the editor.
