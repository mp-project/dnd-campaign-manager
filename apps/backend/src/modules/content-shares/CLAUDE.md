# content-shares (backend module)

A GM reveals one `STORY` asset of the campaign to all or selected active players until revoked or `expiresAt`. No history, no soft delete: revoke deletes.

## Rules

- Creating and changing a share share-lock its asset (`lockForUse`), so archiving, which ends the asset's shares, never misses one.
- Changing only `expiresAt`/`audience` keeps stored recipients unchecked (one may have left); recipients named anew are checked.
- `revealToAll` (game table): shares content with all players without end, or widens the share it has; the caller calls `deleteExpired` before and `publishChange` after its transaction.
- Expired shares are hidden at once and deleted before the next list/change (outside the transaction).

## Reading

- `GET …/shares/:shareId/content` returns the type's `playerView`: only what its schema describes leaves the server.
- Editors get a preview built from the share's players: `ContentPlayerView.load` takes `readerIds`; content depending on what else a reader sees shows only what every one of them sees.
- `GET …/shares?since=` polling is the fallback for realtime; `assetId` finds the one share of a piece of content (its editor).

## Events

- Changes publish `content-shares.share.*` after commit and `invalidate` `content-shares` without ids.
