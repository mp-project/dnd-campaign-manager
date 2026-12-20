# sessions (backend module)

Game evenings of a campaign: `SESSION`, kind `STORY` but never shared, `src/modules/sessions`, tracked `session`. Follows the content module pattern in `apps/backend/CLAUDE.md` (Module patterns): routes under `/campaigns/:campaignId/sessions` (CRUD, archive/restore, `usages`; list `archived`, `assetId`). Unlike other never-shared story content, players read the sessions they were invited to (below).

## Fields

- `number`: next free per campaign under an advisory lock, never handed out twice while active.
- `state` `DRAFT`/`INVITED`/`CANCELLED` (`RUNNING` through the game table, `PLAYED` through closing): one history group with `invitedAt`/`cancelledAt`/`startedAt`, not revertible.
- `startsAt`, `endsAt` (after the start), `mode` `ONLINE`/`IN_PERSON`, `place`.
- `announcement` (Markdown, for players), `agenda` (Markdown, GM/editors).
- `startSectionAssetId` (an active scene of the campaign), `preparedAssetIds` (≤30 assets of the campaign, no sessions): both no references, issue codes `REFERENCE_MISSING`/`REFERENCE_ARCHIVED` for values named anew.
- `participantIds`: members only (409 `notMember` with `userIds`); not revertible.
- `replyBy` (before the start), `invitationMessage`.
- Writes are GM/editors' (`sessions.create|update|delete|restore|invite`).

## Inviting and cancelling

- `POST …/:sessionId/invite`: `expectedVersion` (checked, like close and cancel, on the session row locked for update), optional `invitationMessage`. Only drafts (409 `notDraft`), at least one participant (`noParticipants`), not started (`started`).
- `POST …/:sessionId/cancel`: 409 `cancelled`. A cancelled session takes no change (the guard refuses with `cancelled`).
- Neither is undone through the history.
- An update of an invited session's `startsAt`/`endsAt`/`mode`/`place` may send `notice` `{ inform, resetResponses }` (tell the participants, ask them again).

## Player view and answers

- Players read sessions they were invited to (`invited_at` set, so a draft called off or closed stays hidden) and played ones they attended: visibility provider `invitedSessions` over `participant_ids`/`attendee_ids`. Player view: no agenda, start scene, prepared content. Drafts stay hidden.
- Answers are the untracked `session_responses` (`YES`/`MAYBE`/`NO`, one per participant).
- `PUT …/:sessionId/response` (`sessions.respond`): only by participants (403 `notParticipant`), only while invited and not started (409 `notInvited`/`cancelled`/`started`); logs `session.responded`.
- Session answers carry `answers` and `ownResponse`; removing a participant deletes their answer.

## Letters and reminders

- Events `sessions.session.invited` (all participants, or those added later), `.rescheduled`, `.cancelled` (only when it was invited).
- Durable `InformSessionParticipantsHandler` writes letters `SESSION_INVITATION`/`SESSION_RESCHEDULED`/`SESSION_CANCELLED` (`notifications.letters.session*`, params campaign/session name, number, `startsAt`, sender, for a new date `previousStartsAt` and `responsesReset`) with push and mail per the `sessions` channel (link `/k/<campaign>/spiel/sessions/<session>`).
- Scheduled task `sessions.reminders` (worker, `SessionRemindersService.runDue`, every minute) records `sessions.session.reminded`:
  - a day before the start to participants who said yes (`START`)
  - a day before `replyBy` to those without an answer (`ANSWER`)
  - only for invited, active sessions of unarchived campaigns invited over an hour ago (checked again under the session's lock when claimed)
  - each is claimed once per session, kind and time in the untracked `session_reminders` (a moved session reminds again for its new time)
- `POST …/:sessionId/remind` (`sessions.invite`, `SENSITIVE_ROUTE_RATE_LIMIT`) reminds the open ones by hand: answer `userIds`; 409 `notInvited`/`cancelled`/`started`/`noneOpen`.
- Both log `session.reminded`; letters `SESSION_REMINDER` (`notifications.letters.sessionReminder`/`sessionAnswerReminder`) go only to those they still fit.

## Calendar

- `GET …/:sessionId/calendar` (every reader, `text/calendar`, `domain/SessionCalendar.ts`): uid per session, `SEQUENCE` its version, UTC times, the announcement as description, never the agenda; always `METHOD:PUBLISH`, a cancelled one `STATUS:CANCELLED`.
- Every session mail carries the same file (`EmailMessage.attachments`).

## Running

- `start`/`withdrawStart` are called by `game-table` (no route here): any draft or invited session, also before its time; one per campaign (unique index, 409 `otherRunning`).
- A running session isn't cancelled or archived (409 `running`) and takes no answers (`started`); closing ends it.
- Participants read it, also from a draft, and get a push (`NotifySessionStartedHandler`, no letter, no mail) per their `sessions` setting.
- `sessionIdAt` (chronicle): the session that ran then comes before the planned times.

## Closing

- `POST …/:sessionId/close` (`sessions.close`, GM/editors):
  - `expectedVersion`, `playedMinutes` 1..1440
  - `attendeeIds` (participants, earlier attendees or members, else 409 `notMember`)
  - `recap` ≤2000, `protocol` ≤50000 (Markdown, mentions), `protocolShared`
- Turns a running or started (409 `notStarted`), not cancelled draft or invited session into `PLAYED` (`playedAt`, in the state's history group, not undone).
- A played session isn't closed again or cancelled (409 `played`); answers end (`notInvited`).
- Review fields change through `PATCH` only once played (409 `notPlayed`).
- Answers carry `played` (`minutes`, `attendeeIds`, `recapHtml`; full and detail also `protocolHtml`): the full view always, players only while `protocolShared`.
- Experience is not part of it: the frontend offers the characters' award afterwards.

## Dashboard and realtime

- `GET /me/sessions` (dashboard, `private`) answers across the account's campaigns:
  - `upcoming`: the sessions to come (invited ones it reads, drafts for game master and editors, until their planned end, at least 24 h after the start; a running one until it is closed) with `manages`, `isParticipant`, `ownResponse`, `answers` counted
  - per campaign `nextStartsAt`/`lastPlayedAt`
- Changes send `sessions` to the members (`PublishSessionChangesHandler`, also for scene names).
