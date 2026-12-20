# content-frame (backend module)

Answers for the window around content (dialogs, peeks, pinned windows), so opening it takes one request instead of one per module. No tables, no writes; other modules' rules decide everything.

- `GET /campaigns/:campaignId/assets/:assetId/frame`: name, status, facet, `contentId` (the id in its module's table, from `texts.table` of the content type), licence and languages, origin, cover with links in both sizes. Not stored by the browser (signed links).
- `GET …/assets/:assetId/appearances`: factions (of a person), quests, encounters and scenes the content appears in, in the shape of the modules' own lists. Scenes only in the full view.
- Both resolve the viewer's access once and hand it on (`listFor`, `coversFor`, `describedOf`); content the viewer doesn't read is 404.
- A further part belongs here only if every window needs it; what only one kind shows stays in its module's detail answer.
