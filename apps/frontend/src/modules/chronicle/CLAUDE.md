# chronicle (frontend module)

What happened in a campaign: one page for every member plus parts the session dialogs use. No content type, no editor drawer.

## Page

- GM/editors `/k/<campaign>/chronik` (section "play", after "Sessions"), players `/k/<campaign>/spiel/chronik`.
- Entries newest first under a heading per session ("Zwischen den Sessions" otherwise).
- `ListToolbar` filters kind and "Anzeigen" (open threads, character values); character values are left out unless asked, which is said above the list. Search over written text.
- Realtime `chronicle` reloads `campaignKey(…, "chronicle")`.

## Entries

- `ChronicleEntries` (shared with the session dialog): time, the kind's sign, then
  - a recorded entry's sentence (`sentence.ts`, `useChronicleSentences`: `chronicle.codes.*` with names by current name, the subject opening through `ReferenceName`), or
  - a written entry's `textHtml` with what it is about below;
  - badges open thread / resolved / "Nur SL" / chosen readers.
- Menu: edit, resolve/reopen at once, delete after asking.
- `ChronicleEntryDialog` (`useVersionedForm`, `entryEditing.ts`: only changed fields):
  - written entries: text (`RichTextEditor` with mentions, `autofocus`), kind, subject (`ContentReferenceInput`), session ("Nach Zeitpunkt zuordnen" only when new), readers (Nur SL / Alle Spieler / Ausgewählte), thread;
  - recorded ones: only session, readers and thread.
- API reasons in `errors.ts`.

## In the sessions dialogs

- The session dialog shows `SessionChronicle` once a session started (not cancelled).
- The close dialog has `ProtocolDraftButton`: the session's entries oldest first as Markdown points, subjects as mentions, appended to the protocol.
