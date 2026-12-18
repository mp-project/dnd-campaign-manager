# storylines (frontend module)

The game master's plot plans: storylines (`STORYLINE`) with acts, scenes (`STORYLINE_SECTION`), ways, conditions and a canvas. GM/editors only at `/k/<campaign>/abenteuer/storylines` (first entry of "Abenteuer"); players have no page. Follows the list, view and editor patterns of `apps/frontend/CLAUDE.md` (never shared, so no visibility section); below is what differs.

## List

- The list is a tree (`treeRowsOf`): storylines by name, each with its acts and their scenes: start first, then scenes, endings, side scenes last (with "Mit Eintrittsbedingung"/"Jederzeit zugänglich" and "wiederkehrend", `sideNoteKeys`); scenes in no act below the acts.
- Storylines and acts open and close; a search keeps what it hits and opens it.
- Filters: structure, game state, "Archiviert". Columns: kind (structure or the scene's kind/ending), state, contents (scenes and endings, a scene's ways on, from `xl`).
- Storyline menu: view, pin, archive with undo (the scenes go along and come back), restore. An act's menu: "Im Fokus öffnen".
- A scene's menu edits, archives with undo, restores and deletes for good (`purge`). Archiving is 409 `sectionConnected` while a way touches it or another scene's variant or entry condition names it; those scenes are named by `details.sectionIds`.
- `…/inhalt/:asset` opens a search hit of either kind.
- Realtime `storylines` reloads `campaignKey(…, "storylines")`.

## Views

- `StorylineContent` (dialog `…/:storyline`, peeks and pinned windows of `STORYLINE`): structure/state, summary, "Folgt auf" (`followsFrom`: ends of other storylines leading into it, each opening its storyline and end), the course act by act with every scene (kind, place, ways on), endings (with "Geht weiter in" the storyline each leads into), description, GM notes. Offers "Bearbeiten", "Szene hinzufügen" and "Im Canvas öffnen".
- `StorylineSectionContent` (dialog `…/:storyline/szenen/:section`; peeks and pinned windows of `STORYLINE_SECTION` find it by asset through `GET …/storylines/sections?assetId=`):
  - storyline (opens it), act, place, read-aloud text, description, steps with duration and the place, person and encounter they name, ways on per outcome, what should follow (`SectionEffects`, words in `effects.ts`; also in the canvas's side panel for a selected scene, loaded with it), where it is reached from, an ending's epilogue and "Geht weiter in" (its next storyline, opening it), GM notes;
  - with variants: tabs "Standard" and one per variant with its condition; a variant shows its own parts, the rest like the scene;
  - a side scene shows its entry (condition or always, repeatable or once) and outcomes instead of ways.
- The full views of places, persons and encounters list the scenes they appear in (`InvolvedScenes`, `?involvedAssetId=`).
- The campaign's story flags come from the frontend module `campaign-state` (`campaignFlagsQuery`, realtime `campaign-state`).

## Editors

`EditorDrawer`s (`routes.ts`): opened from the list's menu with `zurueck=liste` they close back to the list, else to the dialog they came from. Both editors check the graph rules at the field before sending and map the API's graph issue codes (`editorShared.ts`, `RULE_CODES`, `storylines.editor.errors.<code>`) onto fields.

**Storyline** (`storylineEditing.ts`): `…/neu` (a draft by default, always planned: the game state shows only once it exists; saving opens its dialog) and `…/:storyline/bearbeiten`. Sections:

- Grunddaten, with a sketch of the chosen structure (`StructureSketch`: one line of scenes, or a story that splits, meets again on one scene and reaches several ends) and its text.
- Akte: an act holding active scenes can't go.
- Routen (`StorylineRoutesField`): name, colour of `ROUTE_COLORS` as swatches (a new route takes the first unused one), description; at most 12; a route a way of the form uses can't go.
- Wege (`StorylineConnectionsField`, only once it has scenes): from a scene that is no end to another active scene, at chosen outcomes or every one, route, note, the condition in short with the condition editor.
- Texte, Verknüpfungen, Verlauf.

**Scene** (`sectionEditing.ts`): `…/:storyline/szenen/neu?akt=` (the storyline's first scene starts as `START`) and `…/:storyline/szenen/:section/bearbeiten`. Kind, end kind, epilogue and outcomes are sent together. Sections:

- Grunddaten:
  - kind (a select). A side scene adds its entry condition through the condition editor (`purpose="ENTRY"`) and "Wiederkehrend"; it is refused while a way touches the scene (`CONNECTION_SIDE`). A kind change sends entry condition, repeatable and next storyline along.
  - end kind; an end's "Geht weiter in" (`nextStorylineAssetId` via `ContentReferenceInput` over storylines (drafts included) without its own; `NEXT_STORYLINE_SELF` checked at the field too);
  - act, place.
- Bild (`CoverPicker`, the card's picture strip).
- Ausgänge: an outcome a way starts from can't go; an end has none.
- Folgen (`SectionEffectsField`): per outcome, at every outcome, or for an end "Am Ende": story flag set/unset (a missing flag created in place), quest to a state, reputation change ±1..100 typed signed, item with quantity, note. An effect at an outcome that is gone shows apart with `EFFECT_OUTCOME_MISSING`. Outcomes and effects are sent together.
- Schritte (`SectionStepsField` with `at`, also for a variant's own steps): kind, minutes, text, place/person/encounter via `ContentReferenceInput`.
- Varianten (`SectionVariantsField`), at most 10, sent as a whole:
  - a tab per variant in order of priority, moved left/right; a refused save opens the first tab with an error, such tabs carry a sign and "(fehlerhaft)";
  - name, the condition in short with the condition editor (`purpose="VARIANT"`);
  - each of read-aloud text, description, GM notes and steps is "Anpassen" (copies the scene's) or "Wie Standard" (null).
- Texte with read-aloud text and an end's epilogue; Verknüpfungen; Verlauf.

`purpose` (`WAY`/`VARIANT`/`ENTRY`) only words the condition editor's hints.

## Canvas

Vue Flow (`@vue-flow/core` + `@vue-flow/minimap`, exact versions, styled with tokens), code in `components/canvas/`.

### Pages

- `…/storylines/:storyline/board`: the whole storyline, acts as bands from left to right.
- `…/:storyline/fokus?akt=<act>`: one act; scenes of other acts a way leads from or to lie dimmed beside it, not movable.
- Opened from the storyline dialog ("Im Canvas öffnen") and the tree's menu (an act: "Im Fokus öffnen").
- `StorylineCanvasPage` with tabs Board/Fokus, act links, route legend and ends.
- Opening view (`openView`): readable at 100 %; the act in focus, on the board the start scene's act, its head at the top left; a storyline that fits is shown whole. "Alles zeigen" fits everything; "Weiter verschieben" at the right edge moves on while the canvas reaches beyond it. Zoom through `ZoomBar` (fitted view = 100 %).

### Layout

- Scenes without stored position lie where `canvasLayout.ts` puts them (deterministic, stored only once moved): acts as columns; inside an act columns by the longest way from the start without ways back, ends last, side scenes in a row of their own below.
- Bands never overlap: `boardLayout` lays acts out from left to right in their order and shifts an act reaching into the room of the acts before it as a whole (`ActBand.shift`). The canvas takes the shift off again when it reports a move, so places are stored in the act's own room.
- Scenes of an act lying on each other (stored with another card size, or placed by two people at once) are set apart for the view, nothing stored (`apart`: in reading order, a scene overlapping one before it moves right in its row a place at a time until free).
- An act's side scenes lie in a dashed lane "Nebenschauplätze" (`ActBand.sideLane`, around them as shown; its label goes below the cards when a side scene lies in the act's top row, `labelBelow`), with a blue head, no "+" and no way target; `wayProblem` refuses ways to or from them (`side`).
- Scenes and side scenes keep apart when arranged (`arrangeAmong`): each is inserted, snapped and offered places to tap only among its own kind, and a scene never lands on the lane's places (`laneFill`); tapping a scene of the other kind puts it on the nearest free place beside it.

### Look

- Acts are bands behind their scenes (`ActBandNode`): opaque parchment areas with the theme's double frame and a soft shadow on a canvas a shade darker (sepia mixed into the sunk parchment); the title as an eyebrow in earth with the number of scenes and the summary below; alternating surfaces; the band of scenes in no act dashed.
- Scenes are large cards (`SceneNode`, `SCENE_CARD` 280×240):
  - a picture strip with the scene's cover (`assetCoversQuery`, one request per hundred scenes) or a pattern with the kind's sign;
  - a head line naming kind and route in the colour of the route every way into it shares (ends in earth);
  - name, summary, place, outcomes (an end: "Weiter in <storyline>", also in the side panel), ways;
  - the start is a navy card with gold, no picture.
- Way labels are parchment cards with a gold rim, outcomes in the route's colour. They lie above the ways Vue Flow lifts for a selection (`.vue-flow__edge-labels` z-index).
- Ways with a condition are dashed with a lock and carry the short text.

### Selection and side panel

- Selecting a scene or a way (`CanvasSelection`, shared with `CanvasSidePanel`: beside the canvas from `xl`, below it otherwise) brings its ways forward.
- The panel shows a scene's act, place, outcomes and ways on/in, or a way's ends, outcomes, route, whole condition and note. A scene opens as a peek through `useContentOpener`.

### Moving scenes

- Dragging (from `md` on; phones arrange by tapping, see below) or arrow keys report the scenes' places when let go (`nodes-change`: letting go carries no position, the last drag position counts). The page keeps them as a draft over the stored places (moved scenes outlined).
- Arranging follows `canvasArrange.ts`, shared by dragging and tapping:
  - The act is the band nearest to the pointer (`bandAt`: the middle of a gap is the border, the act chosen so far kept until another is nearer by more than 48 screen pixels). Another act's band lights up with "Loslassen: in … verschieben"; the receiving band stays gold until saved.
  - Let go on another scene, it goes to that card's nearest edge (`sideOn`: before it taking its place, after it, above it taking its place, below it).
  - Let go in the gap of a row or column where no card fits between (`gapAt`: before the next card of the row, above the lower card of the column, also just left of or above the first), it is inserted there.
  - In both cases only the cards in the way move one place on, up to the first gap (row to the right, column down), so the act makes room across or down (`sceneAt`, `rowsOf`, `insertAt`; a row: the act's scenes with their tops at one height).
  - Else it lies where it was let go, snapped to its neighbours' columns, rows and the usual distance beside them (`snapOf`, golden guide lines), while that is free space among the act's scenes.
  - On another card or beyond them it takes the nearest free place of the act's grid of places, its own row first, at most one place right of or below its scenes (`landingAmong`), so an act grows only by a whole place.
- Grid switch below the canvas ("Am Raster", from `md` on, remembered per browser in `localStorage` `questaria.storylines.canvasGrid`, on by default; phones arrange by tapping the grid's places anyway): scenes land only on those places (`landingAmong(…, grid)`, no guide lines), and arrow keys then move a scene by a whole place to the nearest free one that way (`onGridKey`, before Vue Flow's few-pixel steps).
- Act room: a selected band (click it) can be given room beyond its scenes in whole places, to make room before moving scenes in. Pulled at grips on its right edge, lower edge and corner (`ActBandNode`, `movable` only) or with steppers in the side panel (columns right, rows below, reset; phones too). Only to structure the canvas: kept per storyline and view in the tab's `sessionStorage` (`actRooms.ts`, `ActRooms`, at most 12 each way), never saved, forgotten by "Nach Akten anordnen".
- While targets are tapped every act gets a free column right of its scenes and a free row below (`boardLayout` `withRoom`, `ActBand.room`).
- "Nach Akten anordnen" puts every scene of the view where the generated layout has it into the draft (`arrangedPositions`).

### Drag preview

- While a scene is dragged the canvas already shows the result, judged on one layout fixed when the drag begins (without the scene, its old place held in its act through `boardLayout`'s `hold`, so its act keeps its size until it is let go).
- The act it goes to grows around where it lands and the acts after it move along (never clipped, never overlapping); an inserted row moves on.
- Where it lands shows as a skeleton card ("Neuer Platz", `ActBandNode` `ghost`), its old place as a dashed placeholder ("Vorher", `before`).
- Escape cancels the move: the canvas shows everything as it was, the old place stays marked, letting go reports nothing and the card glides back.
- The preview layout is applied with Vue Flow's `updateNode`, the dragged node left to Vue Flow under the pointer.
- Landing places are given in the act's own room, so the preview is exactly what letting go stores.

### Motion

- Every change of places glides (`canvasMotion.ts`, `createNodeMotion`): one GSAP tween with the motion tokens moves every node that is elsewhere from where it is shown at that moment, bands with their size, through `updateNode`, so ways follow.
- It covers the preview while dragging, letting go (at once, no settling pause; arrow-key runs are still held a moment), arranging, resetting, act room and newer data alike. A new list is handed to Vue Flow at the places shown, then glided.
- With reduced motion the places are handed over directly.

### Tapping (phones and keyboard)

- `CanvasTaps`, started in the side panel.
- "Verschieben" shows the free places as targets (`dropTargets`: the end of each row, a new row below each act, not the scene's own act when it is alone there; `DropTargetNode`); tapping another scene inserts it there.
- "Weg hinzufügen", then tapping the target scene, draws a way.
- The canvas zooms in when the view is too small to tap; Escape or "Abbrechen" ends it.

### Adding and editing scenes

- Added through "Szene hinzufügen" below the canvas (into the act in focus or the selected band), "Szene in diesem Akt hinzufügen" in an act's side panel, and in the empty canvas; edited through "Bearbeiten" in a scene's side panel.
- Both open the scene editor over the canvas (child routes `…/board/szenen/neu?neuIn=<act>`, `…/board/szenen/:section/bearbeiten`, the same below `fokus`; `canvasPageOf`, `canvasSection` in `routes.ts`), so the draft stays (the leave guard lets them through). Saving returns to the canvas with the scene selected (history state `canvasSelect`).

### Ways

- Edited on the canvas too (`editable`, same width rule as dragging): a selected scene shows a "+" (its source handle) to pull a new way from; a way's arrow (or start) is pulled to another scene (Vue Flow edge update).
- While a way is drawn or moved the whole card of a scene takes it (`scene-drop`, a target handle covering the card that only answers while connecting).
- The side panel changes a way's start and end (selects), outcomes, route and note, or removes it.
- `canvasDraft.ts` holds the rules and the draft:
  - `wayProblem` mirrors the API's: not to itself, never on from an end, one way per pair, one way on per scene of a linear storyline; a refused gesture is a toast.
  - the draft: `wayChanges`, `newWay`, `movedWay`; changed ways glow.

### Draft and saving

- Everything is one draft until "Änderungen speichern" or "Zurücksetzen" (drops it).
- Saving order: act changes first (each scene with its current versions), then ways as the whole `connections` with the storyline's versions from when the draft began (so a change in between is 412 instead of being overwritten; graph rule codes named), then `PUT …/positions` for the view. What fails stays in the draft. While saving, the canvas takes no changes.
- A 412 on the ways asks: "Neu laden" drops the own ways and saves the rest, "Meine behalten" lays them over the new state.
- A way draft equal to the stored ways drops itself; act changes and ways of scenes archived meanwhile leave the draft.
- Leaving with a draft asks (`useLeaveGuard`, whose `keepsInput` lets another act of the focus keep it). Newer data waits while a scene is moving.

## Conditions

- Written in `ConditionEditorDialog` (`components/conditions/`), opened from the side panel's way (into the draft) and the storyline editor's ways (into the form):
  - the root is a group "Alle davon"/"Eines davon" with "nicht";
  - tests: scene ended with outcomes, scene played, story flag set, quest in states via `ContentReferenceInput`, reputation at least a tier of a faction, person or place;
  - groups up to the API's depth (a negation counts as a level);
  - a missing flag is created in place (`FlagDialog`, chosen at once);
  - below, the condition as it will read.
- `conditionEditing.ts`: `editTreeOf`/`conditionOf` (a root with one test becomes that test, an empty root no condition), `checkConditionTree`. Names of content chosen anew are looked up through `useConditionReferences` (`conditions.ts`).
- Written out by `conditions.ts`: `conditionTree` folds `NOT` into the node it negates; `useConditionText` words each test with names from the storyline and the campaign's flags, never an id; `short` for the way (first test and how many more).
- The side panel and the scene dialog's ways show the whole tree (`ConditionTree`).
