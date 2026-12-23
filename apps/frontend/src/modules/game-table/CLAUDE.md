# game-table (frontend module)

The game table ("Spieltisch"): the running session for game master and editors, and the players' board ("Spielbrett"). Rules, routes and 409 reasons: `apps/backend/src/modules/game-table/CLAUDE.md`.

## Page

- `/k/<campaign>/spieltisch` (route group `table`, `layouts/TableShell.vue`): full screen without the navigation, head as the named view `head` (`TableHead`: clock, pause, end, menu), search, reports and letters, pinned windows. On phones the head takes two rows.
- `GameTableView`: without a running session `TableStart` (start a session near its time), else the open chapter in one of three layouts: `TableApp` (phones, always), `TableBook` (default) or `TableSheet` (one page to scroll) as the campaign's setting `gameTable.view` says. The view fills the shell and scrolls itself. Chapters know no layout; they get `ChapterProps` (`flagged`: the content the scene names stands beside it already, `light`: small pictures).
- Chapters (`chapters.ts`, one component each under `chapters/`): scene (`CurrentScene` or `FreePlay`), show (`ShowChapter`, "Zeigen": content searched for here (kept per campaign while the page is open, `showSearched.ts`), the scene and what it names, what is linked to them, the prepared content; one `ShowableRow` each with its pictures, "Nur Bild" (its cover, `ShowPictureButton labelled`) and "Mit Text" (`ShowOnBoardButton with-text`)), group, story, preparation, notes, chronicle. **Nothing loads before it is needed**: code and first data of a chapter when it is opened or pointed at on the bookmark (`prepare`); `status` drives `ChapterIcon` (ring while loading, a short hop when ready). A new chapter: entry in `TABLE_CHAPTERS`, component, text `game-table.chapters.<id>` (short, it stands in the wheel).
- `CurrentScene`: variant that counts (others to look at), place, a compact head (name, kind, "Am Spielbrett zeigen" in one line, then the place) and a row of small pictures (`TablePictures`: the scene's cover first (no large picture of its own), then its place's and those of what it names, covers and further pictures, each opening `PictureViewer` with "Bild am Spielbrett zeigen"), texts, steps, content named (opens the usual peeks), music, `OutcomeChoice`, `SceneSuggestions`, `SceneWays`, `SideScenes`.
- `ScenePath`: the last scenes; earlier ones open `VisitDialog` (outcome and suggestions changeable any time), the last change can be taken back. "Zurück zu …" in free play takes free play back, so the scene goes on where it was left; picking it anew starts another visit.

## Book (`book/`)

- `TableBook`: cover, page edges and fold around one viewport. `usePagedFlow` lays the chapter out in CSS columns, one per page, two side by side from 820 px; turning shifts the flow by a spread, so everything stays real, focusable content (focus on another spread turns there). Paging by buttons, arrow/page keys and mouse wheel.
- For chapters: grid wrappers carry `flow-block` (grids don't break over columns); `data-book-break` marks where the right page may start (the last mark whose preceding content still fits on the left page wins); a heading that isn't `h1`–`h3` or `.label` gets `flow-head` so it never ends a page alone.
- Bound like a real book: leather cover (`--leather-grain`), the page stacks on both sides as thick as what was read and what is left of the chapter, pages with fibre (`--paper-fibre`), aged edges and a curve into the fold, corner ornaments, running heads (`heads`: left the session, right the scene or chapter), folios with rules. Printed, not filled in (book only, `.flow` styles): cards and boxes lose their ground, sections open below a short ornamental rule, the scene's text (`data-book-initial`) opens with a drop cap.
- `turnLeaf` turns clones of the pages in 3D on a change of chapter, scene or spread, bending the leaf in strips with light and a shadow on the pages below; none with reduced motion.
- `BookRibbon`: the bookmark with the chapters, behind the book, slides out with the names on hover, focus and touch. `BookFlags`: index flags with `useTableReferences` (content of the scene, then the prepared one), opening the content; several of a kind share one flag with their number (`FlagTray`: round pictures with names, scene apart from prepared, pictures loaded on first opening); what doesn't fit stands behind "+n". While a window is open they ride at its left edge (`peek-window-rider`, same timing as the window).
- `BookCharacters`: the players' characters (`useTableCharacters`: active and with a player) as bookmarks with their portraits at the top right. They rise with the name when pointed at, open the character over both pages (`CharacterSpread` of `characters`, each page scrolls for itself) and close it again; the chapter stays laid out below, where it was. Opening a chapter closes it, in one turn of the leaf. The scroll view has the portraits in its chapter bar, phones in the wheel's outer ring (first) with the way back in the bar above.
- Flags and bookmarks ride at the edge of an open content window (`usePeekRide`).
- Content opened at the table (flags, references, mentions) slides in from the right beside the chapter: the view gives peeks a place (`useContentPeekPlace`, book and scroll view; phones keep the sheet). It starts at the book's fold, so the left page stays readable; other content turns the old over like a page (`ContentPeekWindow`, the list window's effect).

## Players' board

- `/k/<campaign>/spiel/spielbrett` (`BoardView`, nav `player-board`): `BoardStage` in the middle (a scene's picture and text read aloud, revealed content with its player view, else the campaign's picture), the six latest discoveries as tilted cards (`BoardCard`; at both edges from `xl`, else below to swipe), `CharacterDock` of `characters` in `#player-dock` with a private quick note. Without a running session the next one.
- `gameBoardQuery` (`live`), reloaded by `board`, `sessions`, `content-shares`.
- `ShowOnBoardButton` shows or takes off: at the current scene (in the variant looked at) and in the head of every content window at the table (`PeekActions`). Showing shares and releases nothing: the players read what is shown only while it lies there. Window heads at the table also offer showing only the cover (`ShowPictureButton cover`), which reveals nothing. `BoardStatus`, a small chip in the table's head, says what is shown and takes it off. Where it stands at the table, what is shown carries an eye (`ShownMark`, `useShownOnBoard` of `boardShown.ts`): pictures in the rows (`PictureGallery` `marked`, also a scene's or place's cover while the scene is shown), the text read aloud framed in gold, content named, index flags and their trays, the characters' bookmarks.
- Characters are offered too (`CharacterSpread` slot `actions` at the table) and shown without asking. Pictures shown whole (`ContentPicture` zoom, `PictureViewer`) get `ShowPictureButton` while the table is open (`providePictureAction` of `@/core/ui/pictureActions`, so media knows no game table).
- Presentation for a second screen: `/k/<campaign>/spiel/spielbrett/praesentation` (`player-board-presentation`, `meta.presentation`: PlayerShell without navigation and bars, no dock), opened from the table's menu as a popup seen as every player (`?ansicht=alle`); a picture shown by itself fills the whole screen there; the menu also opens the board as each player in a new tab (view as player, see `campaign-memberships`).
- No fight, dice, music or map with tokens yet.

## Phones (`mobile/`)

- `TableApp`: the chapter's name on top, content below it, `TableWheel` bottom right: inner ring chapters, outer ring the characters and the same references, turned by finger or focus. Geometry is pure (`wheel.ts`).

## Data

- The table's own page opens with `openedGameTableQuery`: the first time it also brings session, scene, storyline and flags (`GET …/opening`) and puts them into their own queries' caches.
- One query `gameTableQuery` (policy `live`); every change answers the whole table, `useGameTableActions` writes it into the cache and turns 409 reasons into toasts (`errors.ts`).
- The table carries only decisions (ids, checks); names and contents of the scene come from the storylines' queries (`sceneData.ts`).
- Realtime areas reloading it: `index.ts`.
- `useSessionClock` ticks on the client from `startedAt`, `pausedAt`, `pausedMs`.
- `model.ts` holds the rules worth testing: ways per outcome, conditions written out with their results, suggestions (`stale`: taken over at another outcome, the change stays).

## Shared with the sessions

- `RunningSessionButton` (shell part `header`): while a session runs, the top bars of the whole app lead whoever runs it to its table, its players (and everyone in the player view) to the board (`mySessionsQuery`, also from other campaigns and the dashboard).
- `SessionRunBar` (start, or clock with "Zum Spieltisch", pause, end, withdraw) and `SessionStartDialog` are used by the sessions page, the session's view and the campaign overview. Start is offered from 12 h before the planned time (`startsSoon`), in the session's own view always.
- Ending is the sessions' `SessionCloseDialog`.
