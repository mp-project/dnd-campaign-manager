# feedback (frontend module)

`FeedbackButton` in the top bars (`shell.header`) of the signed-in shells opens `FeedbackDialog` (bug, feedback, help). Visitors without an account use the contact form.

- **Picture:** `drawPage` (`screenshot.ts`, `html2canvas-pro`, own chunk) draws the visible page in the browser, no screen sharing prompt. It starts after the dialog moved in; the overlay holding `OUTSIDE_PICTURE` is left out. Icons from the sprite are inlined into the copy, `[data-picture]` in `main.css` replaces what html2canvas draws wrongly (transparent gradients); check new effects of the shell there. Heavy pages leave out rows far below the view.
- `ScreenshotEditor`: dragging blacks areas out; `pictureOf` paints them into the file, so nothing below them is sent.
- **Log:** `@/core/log/recentLog` notes console lines, logger lines, failed requests (pattern, status, code, request id) and opened pages in memory (200, cut, without tokens, mail addresses, queries and slugs), emptied when the session changes.
- Both attachments are shown before sending and can be left out (chosen for bug and feedback, not for help): pictures can show private notes administrators can't otherwise read. Keep that for anything added to a report.
- The report is stored first, the picture follows; a failing picture only changes the toast.
