# game-table (backend module)

A session while it is played: the running session, the playthrough of the storylines, where the characters are. `src/modules/game-table`, no content type, live state without history; every change logs `gameTable.changed`. Game masters and editors only (`gameTable.read`/`gameTable.run`, others 404); every member reads the board (`gameTable.readBoard`).

## Tables

- `game_table_runs`: one row per started session (who is at the table, pauses, what the players' board shows). That a session runs, and since when, is its own state (`sessions`: `RUNNING`, `startedAt`).
- `game_table_visits`: the playthrough of the campaign **across sessions**, one row per time in a scene. The row without `left_at` is the current scene (unique per campaign); none: free play. `previous_visit_id` is what taking back returns to.
- `game_table_arrivals`: one row per character and arrival; the newest is where it is (place null: unknown), all of them the places visited.

## Routes

Under `/campaigns/:campaignId/game-table`; every change answers the whole table.

- `GET`: `session` (null without a running one), `scene`, `visits`, `characters` (active ones, `present` while the player is at the table), `places`.
- `GET /opening`: the table with the running session, current scene, its storyline and the flags, each as its own route answers it; for opening the page only. A part gone meanwhile is null.
- `POST /start` (`sessionId`, `expectedVersion`, `presentUserIds`): `SessionsService.start`, then enters the session's `startSectionAssetId` if still playable, else goes on where the group stopped. `POST /withdraw-start`: the session is planned or invited again, scenes entered stay.
- Closing is the sessions' `close`; the current scene stays for the next session.
- `POST /pause`, `PUT /present`.
- `POST /scene` (`sectionId` or null for free play, `expectedVisitId`, `outcomeKey`): any storyline's scene. An outcome not given is taken from the way if it is the only one there and starts from one outcome alone.
- `POST /scene/back`: deletes the current visit and opens the one before; from free play opens the last one.
- `PATCH /visits/:visitId`: outcome (also without a running session) and steps.
- `POST /visits/:visitId/effects/:effectKey` (`characterAssetId` for an item): takes over one effect of a scene played.
- `POST /whereabouts`: characters arrive at a `LOCATION`; those already there get no row.
- `PUT /board` (`assetId` or null, `variantKey` of a scene, or `mediaId` alone: one of the campaign's pictures, 409 `notPicture` otherwise): what the players' board shows until something else is shown or the session ends. Nothing is shared or released with it: story content (what could be shared, `ContentSharesService.assertShareable`), rule content and characters (active only) are readable for players one by one while they lie on the board of the running session (visibility provider `shownOnBoard`, `listed: false`: never in lists, discoveries or search), never a scene (its name is the game master's). Changing the scene shows nothing by itself.
- `GET /campaigns/:campaignId/board`: the players' view. Of a scene only the text read aloud and a picture (its cover, else its place's if the viewer knows the place; only `WITH_ASSET` ones), **never its name**; content as a reference while it is active and the viewer reads it. A picture (`PICTURE`) by its display variant, null while it is being prepared. The session's name only for those invited.
- 409 reasons: `notRunning`, `sceneChanged` (another device was faster), `sameScene`, `sceneArchived`, `nothingToTakeBack`, `outcomeMissing`, `stepMissing`, `placeArchived`, `notMember`, `effectApplied`, `effectOutcome` (belongs to another outcome), `characterMissing`, `reputationDisabled`, `atLimit`; from the sessions `running`, `otherRunning`, `played`, `cancelled`.

## Rules

- All changes of a campaign's table wait for each other (`lockForKey` `game-table:<campaign>`).
- `offPlan`: no way of the storyline leads from the scene before at its outcome. Not for side scenes, the first scene, the planned start, or the storyline an end goes on in.
- Conditions are evaluated on reading by `evaluateCondition` of `storylines` (`MET`/`UNMET`/`UNKNOWN`); `factsFor` loads only what they ask for. The first variant that is `MET` counts; one without condition never. A way or side scene without condition is open. The check advises, it never blocks a change.
- Effects are suggestions: each is taken over by itself and once per visit (`applied_effect_keys`), as a change of its own module with its history (flag, quest state, reputation, item handed out). Changing the outcome or taking the scene back leaves them.

## Chronicle, realtime, export

- `game-table.scene.entered` (`scene.entered`, GM only) and `game-table.location.entered` (`location.entered`, players; params `whole`, `count`, `characterAssetId`). Taking a scene back leaves its entry.
- Changes send `game-table` to game master and editors, without ids; showing, pausing and going on also send `board` to all members. Clients also reload on `sessions`, `storylines`, `campaign-state`, `quests`, `reputation`, `characters`, `locations`, which change what the table answers.
- `game-table-visits.json` and `game-table-arrivals.json` belong to whole campaigns, never to packages; runs aren't exported.
