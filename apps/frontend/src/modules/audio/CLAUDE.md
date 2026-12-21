# audio (frontend module)

Music of a campaign for the game master's device: playlists, ambience, effects, and the player in the shell. GM/editors only. Editors follow the editor pattern in `apps/frontend/CLAUDE.md` (Content module patterns); the page is its own layout.

## Page

- `/k/<campaign>/abenteuer/musik` (after "Story-Merker" in "Abenteuer"); tabs with own URL: Playlists, `…/musik/ambience`, `…/musik/effekte`.
- The player on top (`PlayerControls`: track, previous/play/next, time line to jump).
- Playlists beside the tracks of the chosen one (each playable, "Alle abspielen"); ambience as switches with a volume while running (several at once); effects played once per tap. Sounds without file can't play.
- Each tab's primary action creates (playlist, ambience, effect); menus edit and archive with undo; "Archivierte anzeigen" below the tab restores.
- Realtime `audio` reloads `campaignKey(…, "audio")`.

## Playback (only on this device)

- Pinia store `useAudioPlayer` (`player/store.ts`):
  - queue of a playlist; after the last track the first again;
  - tracks whose file isn't `READY` (being scanned) are skipped and shown with their state; sounds without a ready file are not played;
  - "previous" after 3 s restarts the track;
  - ambience layers with own volume; effects;
  - a fresh signed link (`loadMediaLink`) right before each file starts and once more when it fails; a slow link never starts over a later click.
- `AudioEngine` (`player/engine.ts`, Howler `html5` streaming): crossfade between tracks, looping layers, one-shot effects; a track's end counts once. It is loaded dynamically on the first play, so Howler stays out of every other page.
- The mixer (overall, music, ambience, effects, crossfade 0–10 s) is per browser (`localStorage` `questaria.audio.mixer`, `player/mixer.ts`).
- The CSP allows `media-src` `https:`/`blob:` for the signed links.

## Shell parts

- `AudioMiniPlayer` in the top bars only while something plays: play/pause, the track's name from `xl`; opens `PlayerDialog` with controls, `MixerPanel` and the way to the page.
- `AudioSessionGuard` silences everything when another campaign opens or the signed-in shell goes (account pages without campaign let it play on).

## Editors

- `EditorDrawer`s below their tab: `…/musik/neu`, `…/musik/:playlist/bearbeiten`, `…/musik/ambience|effekte/neu`, `…/:sound/bearbeiten`. The tab gives a new sound its kind; closing leads to the tab of its kind.
- `editing.ts` on `useVersionedForm`, only changed fields with both versions.
- A new one opens its editor at the tracks/file after saving (`?abschnitt=titel|datei`), since files are saved at once (`tracks.ts`, `useTrackActions`).
- `TrackListField`:
  - uploads several files (the playing time read by an `Audio` element, `uploadMediaFile`'s `durationSeconds`); a file that fails is named with its reason (`notAudio` included), the others go on;
  - attaches files of the library (`AudioLibraryDialog`, `GET …/media?kind=audio`, files already attached left out);
  - moves tracks (every changed `displayOrder` saved with its version);
  - renames title/artist in the value editor;
  - removes with "Rückgängig" (the file stays in the library).
- `SoundFileField` replaces a sound's one file (the new one attached first, then the old taken off).
- The playlist and sound editors list "Kommt vor in" (`MusicUsages`: the API's `typedUsages` by current name, opening through `useContentOpener`).

## Music in other content

- `MusicFields` in the other editors' section "Musik"; values are asset ids; archived or gone ones are named as such. `musicFields.ts`: `musicIssueKey` maps `REFERENCE_MISSING`/`REFERENCE_ARCHIVED`/`SOUND_KIND` at the field.
  - a place's ambience (≤5);
  - an encounter's playlist and sounds (≤12, both kinds);
  - a storyline's playlist;
  - a scene's playlist (the storyline's plays when it has none, said at the field) and ambience (≤5).
- Their full views show `ContentMusic`, only with `audio.read`: play/pause the playlist (a scene falling back to its storyline's), ambience switched, effects played once; archived or file-less music left out.
