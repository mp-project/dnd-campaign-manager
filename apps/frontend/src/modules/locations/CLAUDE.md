# locations (frontend module)

Places (`LOCATION`): list as a tree, atlas, board and markers. Follows the list page, view, editor and story content patterns in `apps/frontend/CLAUDE.md` (Content module patterns).

## Pages and list

- GM/editors `/k/<campaign>/welt/orte` (first entry of "Welt"), players `/k/<campaign>/spiel/orte`.
- The list is the whole hierarchy as a tree (`toTree`): each place after the one it lies in, siblings by name, indented by depth.
- Search and filters (type, accessibility, visibility, "Archiviert") narrow it but keep the places above a hit, dimmed (`narrowTree`).
- Menu: view, pin, "Ort darin anlegen", archive with undo, restore.
- Tabs Liste/Atlas/Board (`LocationsTabs`; Board only for GM/editors).
- Realtime `locations` and `content-shares` reload its queries (`campaignKey(…, "locations")`).

## View

- `LocationContent` (dialog `…/:location`, peeks and pinned windows of `LOCATION`): kind, path (each place opening its own view), epithet, accessibility/condition/status, summary, condition of entry, description, secret (full view with revealed or not; players once revealed), ways both directions with duration/mode/danger and the GM note, GM notes.
- Texts in `format.ts` (`useLocationFormat`).

## Editor

- `…/neu` (`?in=<place>` from the menu's "Ort darin anlegen" with the next level's kind), `…/:location/bearbeiten` from menu and dialog.
- Sections:
  - Grunddaten: kind with its level, "Liegt in" offering only places the kind fits in (`fitsIn`: a higher level, or a site in a district) and none inside the place itself (`withInside`), epithet, summary, status;
  - Sichtbarkeit: the place's share, as in the story content pattern;
  - Zugang & Zustand;
  - Texte: description, secret with the reveal switch only once stored, GM notes;
  - Wege: own ways with hours/minutes; places already joined by a way of theirs leading back aren't offered; ways of others listed;
  - "Bild und Karte": the cover and the map (`CoverPicker` with `role="MAP"`); the atlas links there (`?abschnitt=bild&zurueck=atlas|board`, closing returns there);
  - Verknüpfungen, Verlauf.
- `locationEditing.ts`: a refused kind change because of a place inside (`PARENT_LEVEL` while the own parent fits) shows at "Art".

## Atlas and board (one page)

- Atlas and board are one page (`LocationMapPage`, prop `view`) behind two thin route views, so unsaved changes never cross over.
- Atlas `…/welt/orte/atlas` (players `…/spiel/orte/atlas`; `?ort=<place>` opens that place's map):
  - the map of one place (its `MAP` picture via `assetCoversQuery(…, "MAP")`, the world takes the picture's proportions; without one a dotted surface) with the places right inside as `LocationPin`s;
  - a select and "one level up" choose the map; a pin with places inside opens its own (the choice stays on the page, so switching keeps unsaved pins);
  - any place can be opened in the atlas, also one without places inside (a room is its map with markers, no own page).
- Positions (GM/editors):
  - put places on the map ("Auf die Karte": middle of the view), drag them or move the selected pin with the arrow keys, take them off;
  - nothing is stored until "Positionen speichern" sends every change in one `PUT …/positions`;
  - `mapEditing.ts`: stored positions with versions incl. `removed`, the draft over them, only real changes with the `expectedVersion` each place had when first moved (`setDraftPoint`), so a place moved by somebody else meanwhile is a 412 even after a reload;
  - a 412 asks to discard or save again (then overwriting); leaving with unsaved pins asks.
- Players read the maps of the places shared with them (positions only of places whose own parent they read too).
- Board `…/welt/orte/board`:
  - a fixed surface (`BOARD_WORLD`, grid) where the places inside one place, or those at the top ("Oberste Ebene", the default), lie as `LocationBoardCard`s (`BOARD_CARD`, kept wholly on the board by `clampCard`);
  - each card opens the place or its own board;
  - the place's map can be switched on as a faint underlay.

## Markers

- Markers of the open place lie on its map too (`LocationMarker`: numbered chip, label beside it when `showLabel` or selected, GM-only ones dashed).
- GM/editors add one with "Markierung hinzufügen" (middle of the view) in `LocationMarkerDialog`: label, target via `ContentReferenceInput`, visibility, label on the map, GM note; `useVersionedForm`, only changed fields; delete with confirmation, numbers never reused.
- They drag it or move it with the arrow keys: each move is stored at once (`PATCH` with x/y; a stale one snaps back with a toast).
- Selecting a marker shows label, target (opens through `useContentReferences`) and, in the full view, the note.
- Players get only `WITH_LOCATION` markers without note (`markerEditing.ts`).
