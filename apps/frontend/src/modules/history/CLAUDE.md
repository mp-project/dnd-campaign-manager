# history (frontend module)

The section "Verlauf" every content editor ends with. No page.

## Panel

- `useHistorySection` gives the section, `HistoryPanel` shows it for the content's `assetId`.
- One request `GET /history/asset/:assetId?includeChildren=true` covers the content's own row, asset, links and pictures, below `campaignKey(…, "history")`; any invalidation of the campaign's other queries reloads it too (`FollowingQueryClient` in the query client).
- Entries per action (`entriesOf`): who, when, "Stand n" of the content's own row, undone ones marked.
- Simple values show as before → after (`shownValue`); codes, ids, long texts and rule parts are only named "geändert"; baseline values only as the value before.
- Field names in `history.fields.*` (`fields.ts`, `historyFieldKey`); a word that reads differently for one kind of row sits under `history.fields.<entity type>.<field>` (e.g. a scene's `effects` "Folgen"); unknown ones read "Weitere Angabe".

## Undo and restore

- "Rückgängig machen" undoes a whole action (`POST /history/actions/:actionId/revert`).
  - `undoable`: the API's `actionRevertible` per change says whether the whole action can be undone at all, rows outside this history included (nothing only created, no field kept from undoing).
  - An undo is final for everybody (409).
  - On the asset row undoing a restore or `asset.update` is the administrators'.
- "Stand ansehen" (`HistoryVersionDialog`) shows an older state of the content's own row and restores it for the game master and administrators (`…/versions/:version/restore`); name, summary, status and release stay.
- Both invalidate the campaign's queries, so an open form takes the new values in untouched fields.
