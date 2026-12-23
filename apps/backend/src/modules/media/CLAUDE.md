# media (backend module)

Uploaded files of a campaign: tables `media_files`, `media_uploads`, `media_variants` (untracked; picture assignments `asset_media` are tracked as `assetMedia`). **The API must not import `sharp`.**

## Uploads and limits

- Uploads go in 8 MiB parts through the API: announce, `PUT` parts in any order, complete.
  - Size limits are checked on announce, type check/hash on completion under the owner's quota lock.
  - The file row exists only after success.
  - A completion claimed over 15 min ago without finishing (the process stopped) can be aborted and is removed by `media:cleanup`.
- Deleted rows stay until `objectDeletedAt`. `npm run media:cleanup` (`MediaCleanupService`) repairs and needs an external schedule (CronJob `media-cleanup`):
  - it also deletes leftover objects of quarantined files;
  - objects under `media/` younger than an hour stay, since an import stores the object before its row commits.
- Limits come from the owner's plan (`#core/entitlements`, `media.*`; every storage driver; variants excluded, running uploads included):
  - per file type, per campaign and per owner across all their campaigns, archived ones included (so archiving doesn't get around the campaign limit);
  - open uploads per uploader from the uploader's own plan (409 `TOO_MANY_OPEN_UPLOADS`).
- The check runs again under advisory locks (owner, then uploader; `MediaQuotaService.lockForUpload`).
- Write/list answers carry `storageUsage` (campaign plus `account`; null unless admin or campaign owner; 413 has no numbers and no `scope` for others).
- Other modules count into the account's storage through `MediaModuleDependencies.accountStorage` (`register`, `findUsage`, `findLimit`, `lock`, `assertFits`; the media quota's owner lock): marketplace library entries.
- An upload may carry the playing time the browser read (`durationSeconds`, only audio/video, else 400); `GET …/media?kind=audio` is the campaign's audio library.

## Who writes media (`MediaWriteRules`)

- Game master, editors, administrators: everything.
- Players (media permissions are `ANY_CAMPAIGN_ROLE` for upload/update/attach) only pictures of content they write (their characters):
  - an upload names that content (`assetId`, else 403 `mediaForContent`);
  - they attach only files they uploaded (`MediaService.attach` `onlyUploadedBy`, else 404) and change only those (403 `notUploader`);
  - they take any picture off their own content (the file stays);
  - deleting files stays with game master and editors.
- Authors see every picture of their own content (`GM_ONLY` ones too) in its media list, the links and the covers alike (still only as variants).
- `MediaService.copyAssignments` copies a content's picture assignments to a copy (same files of the campaign, role, order, texts, visibility).

## Delivery

- `GET …/media/:mediaId/content` checks rights each time and redirects to a signed storage link (revoked rights can last up to twice `STORAGE_DOWNLOAD_URL_TTL_SECONDS`).
- **`LocalStorage`/`InMemoryStorage` can't redirect** (`supportsDirectDownload`), so the API streams.
- Links contain `STORAGE_S3_PUBLIC_ENDPOINT`, which must not be the app's origin.
- The frontend gets links as data: `GET …/media/:mediaId/link`, `POST …/media/links` (≤100 ids). Clients count from `expiresInSeconds`; links are stable per time window (`downloadUrlWindow`).
- Without direct download, links point to public `GET /media/links/:token` (`MediaLinkSigner`, HMAC with a per-process key, kept short for Fastify's 100-char param limit), which only works through the Vite proxy.

## Campaign picture

- Untracked `campaign_pictures`, one row per campaign, not exported.
- `PUT /campaigns/:campaignId/picture` (`media.campaignPicture`, game master): `mediaId` an image file of the campaign (409 `notPicture` otherwise), null takes it off; logs `campaign.pictureChanged`, sends `campaign` to the members.
- `GET …/picture`: `link` to the display variant once ready, `mediaId` only in the full view.
- `GET /me/campaign-pictures` (dashboard cards): ready ones only.

## Covers and roles

- `POST /campaigns/:campaignId/assets/covers` (≤100 asset ids; `role` `COVER` default, `MAP` for places' maps or `BATTLEMAP` for encounters' battle maps; `TRACK`, audio files of playlists and sounds, is not a cover) answers the cover (`COVER`, primary first, file `READY`) of every readable asset as `mediaId` + `altText`; for players only `WITH_ASSET` ones. The picture comes through the media links; `variants` (`thumbnail`, `display`) puts them into the answer (`links`, same rules as the links routes).
- `POST /campaigns/:campaignId/assets/pictures` (≤100 asset ids, `variants`): every picture of each asset, the cover (primary) first, then its further pictures (`GALLERY`, by `displayOrder`) with `title`, `caption`, `role`, `assignmentId`; by asset in the order asked, players only `WITH_ASSET` ones (overview galleries, the pictures at the game table).
- Images players see need `altText` (check constraint).
- `asset_media.crop` (`{ x, y, width }`, shares of the picture; null: all of it) is the square part shown wherever the picture stands for its content; copies, exports and imports carry it, a new file starts without. The variants stay whole.
- Per language (see Translations in `assets/CLAUDE.md`): `asset_media.language` (null: every language) makes a file the picture of one language; files of the shown language replace the shared ones of their role, shared ones carry `translations` of title, caption and description (`domain/inShownLanguage.ts`). `GET …/media?languages=all` answers all of them for editors.
- A delete hook ends a deleted asset's picture assignments; the files stay.

## WebP variants

- `?variant=thumbnail|display`; made by `npm run media:worker` (`MediaVariantService`, `sharp` limited to ~200 MP and the first frame, no metadata in variants).
- The full view gets the original until a variant is ready; **players get images only as their variant** (never the original with EXIF/GPS; none before it is ready).

## Virus scan

- Optional: `CLAMAV_HOST`/`CLAMAV_PORT`, `#core/scanner`, clamd `INSTREAM` over TCP. Without `CLAMAV_HOST` files are `READY` at once (integration warning `scanner`).
- With it a completed upload is `PENDING` until the media worker's `MediaScanService` scanned it:
  - clean → `READY`;
  - infected → `QUARANTINED` (object deleted, variants `FAILED`, `media.scanned` kept like security events);
  - scanner unreachable → retried with growing pauses (`scan_after`, `scan_attempts`); a broken clamd connection during a scan is an outage (retried), never a crash.
- **Released without a complete scan** (scanner away for an hour, or larger than clamd's 110 MB stream limit) → `READY` plus `media.releasedUnscanned` (level error, security retention, `reason` `SCANNER_UNAVAILABLE`/`TOO_LARGE`) and a Sentry issue per reason (`UnscannedFileReleasedError`), so Grafana/Sentry can alert.
- Only `READY` files are delivered or turned into variants. `PENDING` ones may be attached already (an editor saves the new picture at once, an import its files) and show once `READY`; quarantined ones never.
- The worker sends realtime `media` to the campaign's members when a file became `READY`, was quarantined or its variants are made; `PublishMediaChangesHandler` sends `media` to every member on any picture assignment.
- Full-view answers name the file's `status` (asset media `media.status`, audio tracks and a sound's `file`):
  - editors show "Wird geprüft"/"Blockiert" (`FileScanBadge`, `scanStateOf` in `modules/media`; `MediaImage` with `status` asks for no link meanwhile and shows a blocked file as such);
  - the player skips tracks and sounds that aren't `READY`.
- clamd runs from `clamav/clamav-debian` as user 1000 on a read-only root file system with `deploy/files/clamav/*.conf` (limits, one signature copy ~1 GiB): compose service `clamav` (profile `scan`, `COMPOSE_CLAMAV_HOST=clamav`), Helm `clamav.enabled` (off: more than the namespace budget).
