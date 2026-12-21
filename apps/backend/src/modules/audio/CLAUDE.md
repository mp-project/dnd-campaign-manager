# audio (backend module)

Music of a campaign for the game master's device (`PLAYLIST`, `SOUND`; `src/modules/audio`). "STORY but never shared" in `apps/backend/CLAUDE.md` (Module patterns): GM/editors only (players 404, `campaignRoleDenial: "notFound"`; `assertShareable` refuses); otherwise the content module pattern.

## Content

- Playlists under `/campaigns/:campaignId/playlists`: `mood` `CALM`/`TENSION`/`MENACING`/`COMBAT`/`TRAVEL`/`FESTIVE`/`MYSTERY`/`SAD`.
- Sounds under `…/sounds`: `kind` `AMBIENCE`/`EFFECT`, `volume` 0..100, `loop`; list filter `kind`.
- A sound named as ambience doesn't become an effect (409 `soundInUse` with `blockingUsages`).

## Files

- Files are `asset_media` of role `TRACK`: only audio files, else 409 `details.reason` `notAudio`; set through the media routes (`title`, the artist as `caption`, order, primary).
- Uploaded with the playing time the browser read (`durationSeconds`, only audio/video, else 400).
- `GET …/media?kind=audio` is the campaign's audio library.
- Answers carry `tracks` (`assignmentId`, `version`, `mediaId`, `title`, `artist`, `fileName`, `durationSeconds`, the file's `status` …) and `totalSeconds`; a sound its `file` (the primary track, else the first).

## Music fields of other modules

- Other modules name music in fields (`uuid[]`/`uuid` columns, no references, so music stays archivable and stays named); never shown to players:
  - a scene: `playlistAssetId` + `ambienceAssetIds` (≤5, `AMBIENCE`);
  - a place: `ambienceAssetIds`;
  - an encounter: `playlistAssetId` + `soundAssetIds` (≤12, either kind);
  - a storyline: `playlistAssetId` (the default of its scenes).
- Only values named anew are checked (`AudioService.assertMusicFields`: issue codes `REFERENCE_MISSING`/`REFERENCE_ARCHIVED`/`SOUND_KIND` at the field).
- Those modules register a source (`registerMusicUsage`), so a playlist's or sound's `typedUsages` name them (`STORYLINE_PLAYLIST`, `STORYLINE_SECTION_PLAYLIST`/`_AMBIENCE`, `LOCATION_AMBIENCE`, `ENCOUNTER_PLAYLIST`/`_SOUND`) with their edit route.

## Realtime

- Changes send `audio` to GMs/editors (`PublishAudioChangesHandler`, also for `TRACK` assignments).
