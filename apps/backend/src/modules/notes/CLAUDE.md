# notes (backend module)

Notes of a campaign (`src/modules/notes`), `kind: "AUTHORED"`. The reference module for domain modules: follows the content module pattern in `apps/backend/CLAUDE.md` (Module patterns).

## Fields

- The note row holds text, `category` (`NOTE`, `HANDOUT`, `LORE`, `CLUE`, `JOURNAL`), `pinned`, `visibility`:
  - `PRIVATE`: only the author, not even GM/admins;
  - `GM_ONLY`;
  - `SELECTED` + `visibleTo`;
  - `ALL`.

## Rights

- Every member writes (players default `PRIVATE`, GM/editors `GM_ONLY`); author and (unless private) GM/editors change/archive.
- Only the author changes `visibility`/`visibleTo` (403 `notAuthor`, not revertible).
- Only GM/editors write `gmNotes` (403 `gmNotes`).
- Players open notes to others only while `shareNotes` allows (403 `shareNotesDisabled`, narrowing allowed).
- Never shares or releases.

## Other rules

- Updates change tags before asset fields (lock order).
- Lists carry no text.
- History of a player's or private note stays with the author (`ContentPrivacy.historyOwner`).
- Changes send `notes` over realtime (`PublishNoteChangesHandler`).
