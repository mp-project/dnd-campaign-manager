# content-shares (backend module)

A GM reveals one `STORY` asset of the campaign to all or selected active players until revoked or `expiresAt`. No history, no soft delete: revoke deletes.

## Rules

- Creating and changing a share share-lock its asset (`lockForUse`), so archiving, which ends the asset's shares, never misses one.
- Changing only `expiresAt`/`audience` keeps stored recipients unchecked (one may have left); recipients named anew are checked.
- `assertShareable`: the check of creating a share by itself (story content, active, the type's own refusal); the game table uses it for what it shows on the players' board, which shares nothing.
- Expired shares are hidden at once and deleted before the next list/change (outside the transaction).

## Reading

- `GET …/shares/:shareId/content` returns the type's `playerView`: only what its schema describes leaves the server.
- Editors get a preview built from the share's players: `ContentPlayerView.load` takes `readerIds`; content depending on what else a reader sees shows only what every one of them sees.
- `GET …/shares?since=` polling is the fallback for realtime; `assetId` finds the one share of a piece of content (its editor).

## Events

- Changes publish `content-shares.share.*` after commit and `invalidate` `content-shares` without ids.
