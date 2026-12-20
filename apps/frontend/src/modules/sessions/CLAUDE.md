# sessions (frontend module)

Game evenings of a campaign. Follows the view and editor patterns in `apps/frontend/CLAUDE.md` (Content module patterns); the page is cards, not a table.

## Page

- GM/editors `/k/<campaign>/sessions` (section "play"), players `/k/<campaign>/spiel/sessions` (the sessions they are invited to).
- Upcoming sessions as cards: `SessionDateSheet`, answers per participant, the own answer through `SessionAnswerButtons`.
- Below, past, played and cancelled ones as a chronicle: duration, recap, who came; for GM/editors whether the protocol is shared.
- Menu (`actions.ts`, `useSessionActions`): view, calendar (`…/calendar` as file), edit, invite (asks with an optional message, `SessionConfirmDialog`), remind open ones, close, cancel, archive with undo, restore.
- A session stays upcoming until its planned end, at least 24 h after its start (`dueUntil`, same rule in the backend's `GET /me/sessions`): most evenings have an open end. A running one (`RUNNING`) stands first (`aheadOf`) until it is closed.
- Starting, clock and the way to the game table: `SessionRunBar` of `game-table`, on the page, in the view and on the campaign overview.
- Realtime `sessions` reloads `campaignKey(…, "sessions")`.

## View

- `SessionContent` (dialog `…/:session`, peeks and pinned windows of `SESSION`): date, state, place, own answer, invitation message, announcement, participants with answers, the review (`played`).
- Full view also: start scene and prepared content (`ReferenceName`), agenda.
- A draft offers "Einladung senden", a started one "Abschließen".

## Closing

- `SessionCloseDialog`: attendees (those who said yes chosen), duration from the planned times (after a running session: those present and the time played), recap and protocol (`RichTextEditor` with mentions), share switch.
- Then the characters' `GroupProgressDialog` with the attendees' characters chosen (`initialChosen`).

## Editor

- `…/neu` saves a draft and opens it; `…/:session/bearbeiten`.
- Sections: Grunddaten, Eingeladene, Texte, Vorbereitung, Rückblick (played only), Verknüpfungen, Verlauf.
- A new session has no end filled in.
- `sessionEditing.ts`: times as `datetime-local` in the account's time zone (`zonedInputOf`/`instantOfZonedInput`); an invited session's moved times ask whether to inform and reset answers.

## Letters and shared parts

- Letters (`SessionLetter`) of the four session kinds show the session fresh with answer buttons and calendar, for a new date the old and new day (`previousStartsAt`); `SessionLetterAnswer` answers in the inbox's row, the picture is the day's calendar sheet.
- `sessionAt` in `sessions/model.ts` is the chronicle's time rule on the client (used by the discoveries).
- `NextSession`, `PastSessions` and `UpcomingSessionsCard` on the overviews and the dashboard: see `campaigns`.
