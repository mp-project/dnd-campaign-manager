# import-export (backend module)

Exports of a whole campaign as a ZIP file, imports of content and of whole campaigns, the official package of a new campaign, and content updates. No content type; all tables untracked (`campaign_exports`, `campaign_imports`, `campaign_import_journal`, `asset_origins`, `official_releases`, `content_installs`).

## Exports

- Table `campaign_exports` (job state): `includeMedia`, `status` `PENDING`/`RUNNING`/`READY`/`FAILED`, progress, `counts` per file, `failure` `storage`/`unexpected`/`stale`, `storageKey` `exports/<campaign>/<export>.zip`, `expiresAt`.
- Routes under `/campaigns/:campaignId/exports` (`importExport.export`, GM/editors, players 404; allowed while read-only):
  - `POST` (`includeMedia`; 202; another export under way 409 `exportRunning`, under the campaign row's lock);
  - `GET` (under way, failed or downloadable, newest 20), `GET /:exportId`;
  - `GET /:exportId/link` (signed storage link with `expiresInSeconds`, `url` null without direct download; not ready 409 `exportNotReady`);
  - `GET /:exportId/file` (streams the ZIP where storage gives no links);
  - `GET …/exports/preview` counts what an export by the actor would hold now (records per file, `mediaFiles`, `mediaBytes`; builds nothing);
  - `DELETE /:exportId` deletes a finished or failed one with its file (under way 409 `exportRunning`).
- The request records `import-export.export.requested`; the durable `BuildCampaignExportHandler` builds it in the worker (`CampaignExportsService.build`: never twice; a failure becomes the export's state and is reported, not retried; progress written at most every 500 ms).
- The file streams through `yazl` straight into `storage.put` (media files read one at a time, stored uncompressed) and is kept 7 days, counting toward no limit.
- Scheduled `import-export.exports.cleanup` (hourly) deletes expired files and rows, failed ones after a week, and fails builds unfinished after a day (`stale`); the purge step deletes rows and files.
- Logs `campaignExport.requested|completed|failed|deleted`; changes send `exports` to GMs/editors and the requesting account.

## ZIP format

- `manifest.json`: `format` `questaria.campaign-export`, `formatVersion` 1, campaign name/description/ruleset code and edition, files with record counts, `mediaFiles`, `systemReferences` (global content named by type, slug, family code and rulesets).
- `data/<name>.json` per file, `media/<mediaId>/<file name>`.
- Every record loses `campaignId`, `version`, `deletedAt`, `createdBy`, `updatedBy`. Modules clear what names people: characters without `playerId`, sessions without participants and attendees, chronicle entries without `visibleTo`, media files without uploader.
- Notes only of the game master and editors: players' and non-members' stay out, private ones never (not even the exporting actor's, since every game master and editor downloads the export); `SELECTED` becomes `GM_ONLY`.
- Left out: members, invitations, shares, letters, answers and reminders, item knowledge, uploads, history, outbox, runtime state.
- Re-exports carry `origin` (asset part from the untracked `asset_origins`: where imported content came from first, one row per asset, written once).
- `asset.license` is the content's licence; an import takes it over when creating and overwriting, an invalid one is noted (`INVALID`) and left out.
- Exports of campaigns holding copies name no global content.

## Registering a module's part of the export

**Every module with rows of a campaign registers its part** through `ImportExportModuleDependencies.exports` (`CampaignExports`, at the end of its `register`; the module depends on `import-export`):

- `registerFile`: usually `tableFile(module, name, table, { content, where, map })` over `campaignRows` (the campaign's rows without soft-deleted ones, oldest first); `content: true` for rows with `assetId`, which then carry the asset parts.
- `registerAssetPart`: `asset` (name, slug, summary, status, release), `tags` by name, `media` assignments.
- `registerAttachments` (files).
- `registerReferencedAssets`: ids the content names (reference index, link ends); `assets` describes the global ones.
- `registerHiddenAssets`: content that stays out with its links, tags and pictures.
- Or `exclude` with a reason.
- `tests/integration/import-export.exports.http.test.ts` checks that every table with `campaign_id` is named exactly once.

## Imports of content into a campaign

- Table `campaign_imports`; permission `importExport.import`, GM/editors, players 404.
- An import brings one kind of content (`contentType` = the export's data file: `locations`, `npcs`, `factions`, `monsters`, `quests`, `encounters`, `items`, `spell-lists`, `spells`, `feats`, `backgrounds`) from an export's ZIP or a filled-in JSON template (`{ format, formatVersion, files: { <kind>: [records] } }`). `GET …/imports/templates/:contentType` answers one example entry, `GET …/imports/types` the kinds.
- Routes under `/campaigns/:campaignId/imports`:
  - `POST`: `contentType`, file name, `application/zip` ≤ 4 GiB or `application/json` ≤ 32 MiB, else 413; one open import per campaign under the campaign row's lock, 409 `importRunning`;
  - parts like media uploads: `PUT /:importId/parts/:n` (8 MiB, octet-stream unread), `POST /:importId/complete` (409 with `missingParts`);
  - `GET`, `GET /:importId` (`uploadedParts` while uploading);
  - `POST /:importId/confirm`: `strategy` `SKIP`/`OVERWRITE`/`COPY` for duplicates, `actions` per entry key; only `CHECKED`, else 409 `importNotChecked`; the files it brings must fit the campaign's space, 413;
  - `POST /:importId/resume`: goes on with a `PAUSED` import (else 409 `importNotPaused`); 202, allowed read-only;
  - `DELETE /:importId`: not while `CHECKING`/`APPLYING` (409 `importRunning`; the status is judged in the delete itself); allowed read-only.
- Status flow:
  - `UPLOADING` → `CHECKING`: durable `CheckCampaignImportHandler` on `import-export.import.uploaded`. `ImportArchive` reads the JSON, or the ZIP through `yauzl` straight from the storage in ranges (`StoragePort.getRange`: the directory and file headers from cached 64 KiB blocks, each file's bytes streamed as a range of their own; no temporary copy, neither disk nor memory holds the file); `CampaignImportRunner.check` writes `preview`.
  - Preview per entry: `key` (its asset id, else a name-based uuid by position), `NEW`/`DUPLICATE` with `match` (`ORIGIN`: the same asset or an `asset_origins` row in the campaign, else `NAME`: same kind and name ignoring case), `issues`, `mediaFiles`/`mediaBytes`.
  - Issues: `REFERENCE_MISSING` (content it names is neither an entry, nor in the campaign by id/origin/name: the field is emptied), `MEDIA_MISSING`, `REFERENCE_MISFIT` (`refs.misfit`: the content exists but can't stand there, e.g. a place's parent of the same level: the field is emptied), `INVALID` (the module's create schema refuses, with path; in a result also the fields a refused write names).
  - → `CHECKED` → `APPLYING`: durable `ApplyCampaignImportHandler` on `.confirmed`, as the confirming account (must still be active). Entries go in reference order, each through the module's own create/update use case (its own action, rules, history); entries named by one written later are written again after.
  - Created entries get tags by name, their pictures (stored as media files of the campaign, `PENDING` while scanned, in action `asset.completeImport`) and an `asset_origins` row (not copies). A refused entry fails alone with the module's `code`/`reason`.
  - → `DONE` (`result` per entry `CREATED`/`UPDATED`/`COPIED`/`SKIPPED`/`FAILED`; file deleted) or `FAILED` (`failure` `format`/`version`/`empty`/`ids`/`tooLarge`/`storage`/`unexpected`/`stale`; `interrupted` only on older rows), or `PAUSED` (below).
- Limits and safety:
  - The worker reads only data files an export writes, at most 24 MiB of data and 250 000 objects/lists per import (counted before parsing, else `tooLarge`; pictures don't count), and checks or writes one import at a time per process.
  - **A write cut off goes on where it stopped** (every kind: content, mixed, package, update, official, whole campaign, dataset):
    - the worker holds a session advisory lock `campaign-import-write:<id>` on its own pool connection while writing (a second run finds it taken and leaves); `claim_write` counts `write_runs` and beats `heartbeat_at` every 30 s;
    - `campaign_import_journal` (PK import, kind `ENTRY`/`ROW`/`MEDIA`, file, key) notes what was written: each entry with asset and row id as soon as it is created (`complete` false) and again with its result once done (`later` while it waits for a rewrite), each part row (`refs.remember`/`refs.written`) and a finished part's counts (key `""`), each stored media file;
    - a run again (`ImportJournal`, `loadImportJournal`) restores noted results, completes an entry created but not finished (tags, pictures, origin), skips written part rows and media, and writes the rest;
    - from the 4th run (`MAX_WRITE_RUNS` 3: the first and two restarts) the import becomes `PAUSED` instead (kept 7 days, logs `campaignImport.paused`, a built campaign stays read-only `IMPORTING`); the person goes on with `resume` (`import-export.import.resumed`, runs counted anew) or drops it (a whole campaign is then discarded).
    - Scheduled `import-export.imports.watch` (every minute) finds writes whose heartbeat is older than 10 min and whose lock is free (job gone, BullMQ gave up): it records `resumed` again, or pauses beyond the limit.
  - Open imports are dropped after a day, finished ones after a week; scheduled `import-export.imports.cleanup` (hourly) also fails checks/writes begun over a day ago (`stale`).
- Logs `campaignImport.requested|checked|completed|failed|resumed|paused|deleted`; changes send `imports` to GMs/editors and the importing account (so the frontend's "ready" note reaches it on any page).
- Assets, tags and media provide their part of every import (`imports.provide`; they sit above import-export).
- Links, shares and states of the game don't come along (a package's links do, see marketplace).
- Mentions in every imported text name where the content is now (`withMentions` in the runner; an entry naming one written later is written again); what didn't come along becomes its plain name, people's mentions stay.

## Registering an import type

**A module brings a kind of content** with `importExport.imports.registerType(contentImportType({ file, assetType, schema, toCommand(record, refs), example, create, find, update, rowIdsOf? }))` (module folder `imports/`):

- Every id of the file goes through `refs.asset`/`assets`/`row` (rows of the same file, a place's parent and ways) or `rowsNaming` for lists; `refs.related` finds another file's record (a stat block in `actors.json`).
- Overwriting sends every field with the current versions but never `status`; quests, encounters come in planned.
- `ImportTypeDefinition.create` gets the file's record and may answer `issues`.
- Rule kinds use `ruleImportType`:
  - `fields`: what the create schema takes;
  - `ids`: keys whose ids are remapped anywhere in the definition. A list keeps the ids found; a single id that isn't found takes its list entry (grant, option, condition) along; a binding's `staticValue` shaped like an export's id is remapped as rule content;
  - `takenCodes`;
  - never released; a copy or taken code gets the next free code (`nextFreeCode`), overwriting keeps the code.
- Global content an older file names is found through the manifest's `systemReferences` (a template may carry them too): `AssetsService.findSystemCounterparts` takes global content of the same type and family code (else slug) that fits the campaign's ruleset, so 2014 content finds its 2024 counterpart, and the import takes the campaign's copy of it (its `asset_origins` row). Described content without such a copy is `REFERENCE_MISSING`.

## The official package and chained packages

- `content_type` `official`: the create action of a campaign with `officialContent` writes an `APPLYING` import without file (only when the ruleset has official content; `CampaignImportsService.startOfficialPackage`), so the campaign is read-only `IMPORTING` from the start.
- The worker reads the rule content files of the global content (`CampaignExportBuilder.officialPackage`: the export's own file definitions over the global rows, `campaignRows` with campaign null) and builds them like a whole campaign (`applyCampaign`, writer `release`: rule content created released), each copy with its `asset_origins` row naming the global asset.
- A failed package leaves the campaign as it is (import `FAILED`); its end sends `campaign` to the members.
- Packages chosen with a new campaign (`ImportExportModuleDependencies.packages.queueImports`, `queuePackageImports`) are chained:
  - the first starts as a `package` import in `CHECKING` with `auto_confirm` (or waits in the open import's `follow_ups`, the base package's);
  - it is confirmed by the check itself with strategy `SKIP` (no check step; media room asserted, `storageFull` failure);
  - each import's end (done, failed or stale, in its transaction) starts the next;
  - the campaign counts as `IMPORTING` meanwhile (`listBuilding`).

## A whole campaign from an export

- Permission `importExport.importCampaign` (every account that may create campaigns); `content_type` `campaign`, `campaign_id` null until confirmed, `requested_by` the owner.
- Routes under `/me/campaign-imports`: `POST` (ZIP only; one open per account under a lock on the account, 409 `importRunning`), parts, `complete`, `GET`, `GET /:importId`, `POST /:importId/confirm` with `name` + `rulesetId`, `DELETE`.
- The check answers `preview.campaign` (name, description, the export's ruleset code/edition, records per file).
- Confirming creates the campaign through `CampaignsModuleDependencies.create` (the plan's free place, 409 `campaignLimit`; without the official package, the export brings its own copies) and the worker builds it (`CampaignImportRunner.applyCampaign`):
  - every kind in `CAMPAIGN_ORDER` through its importer; kinds only a whole campaign brings are `campaignOnly: true` (e.g. features, classes, subclasses, species and variants, playlists, sounds, notes, storylines and scenes);
  - rows without content of their own through parts (`registerCampaignPart`: flags, asset links, map positions and markers, scene positions; `CampaignPartRefs` find what was built by the export's ids, `remember` rows others name; records they refuse are listed in the result through `refused`);
  - media no content uses is stored too;
  - global content an older export names goes to the campaign's copy of its counterpart in the chosen ruleset (none, since such a campaign has no official package).
- The game's state comes along (step 5b):
  - the settings first (every section through its own use case);
  - characters without player through the characters' create: every id of the build moved along; answers its rules here refuse are left out, the entry noting `ANSWERS_DROPPED`, so the choices are open; experience and milestone then as exported (action `character.completeImport`, no chronicle entry);
  - their live state as stored (`character-states`; ids of resources, prepared spells and concentration moved);
  - item instances through the instance commands (create, equip, attune; an owner that didn't come along leaves it unassigned);
  - sessions through the create (played ones then closed without attendees, called-off ones cancelled, planned and invited ones drafts; nobody is told);
  - reputation accounts (no start entry) and every entry as stored in its order (action `reputation.takeOver`: nothing booked again, passed on or pushed);
  - chronicle entries as stored (their session, subject and the content their sentence names moved along, chosen readers dropped).
- References to a kind written later are written again at the end; an entry its rules refuse without them waits and is created once they are there (`mayWait`).
- While it is built the campaign is read-only `IMPORTING` (`CampaignPlanLimits.registerImporting`, from the imports in `APPLYING`); a failed build (or a stale one) deletes the campaign again (`CampaignsModuleDependencies.discard`).
- Result `files` counts written/skipped/failed per file. Realtime `imports` goes to the account (`campaignId` once there).

## Files written by hand or by an AI, and the import guide

- Ids may be readable strings (`"ort-silberhafen"`): `referenceKey` (`ImportArchive`) turns every id that isn't an RFC uuid (`isExportId`; made-up `1111…` ids included) into a name-based uuid, both a record's own `id` and every id naming it. Two records with one id: `failure` `ids`.
- `content_type` `content` (`MIXED_IMPORT_TYPE`, campaign route) brings every kind a JSON file or export holds in one import (`checkMixed`/`applyMixed`: the kinds without `campaignOnly` in `CAMPAIGN_ORDER`, sharing `build` with the whole-campaign import); preview entries name their `file`.
- Templates (`GET …/templates/:contentType`, `content` the whole file) are the kind's part of `EXAMPLE_ADVENTURE` (`imports/exampleAdventure.ts`, one small adventure over every kind); `tests/integration/import-export.guide.http.test.ts` imports it whole without a note.
- **Whole campaigns in the guide**: `campaign.files` describes every file only a campaign brings, `campaign.example` is `EXAMPLE_CAMPAIGN` (`imports/exampleCampaign.ts`: the example adventure plus every other data file, ids by hand). A campaign-only type whose record differs from its create command names `recordSchema`; every `registerCampaignPart` names `schema` and `references`. `import-export.guide.http.test.ts` checks that every file is described, its example fits the schema, and the example campaign imports with nothing missing: a new file or type needs a record there.
- Hand-written ids work in whole campaigns too: parts' `refs.asset` takes them, `refs.names(value)` tells an id from other text (a character's answers, a binding's fixed value).
- `media` in the guide: the `media-files` schema and an example; the assignment's schema comes from the media module (`parts().media.assignmentSchema`).
- **The import guide** (`imports/importGuide.ts`): per kind the JSON Schema of a record from its create schema (asset fields as `id`/`asset`/`tags`, ids `x-reference`), the fields naming other entries (found by running the example through `toCommand`) and the example.
  - `npm run api:types` writes it to the frontend's `src/core/api/generated/importGuide.json` (`npm run import-guide:export` in the backend), so a changed create schema or example makes CI's generated-file check fail until regenerated.

## Datasets (`content:import`)

- `src/jobs/importContent.ts` (wiring `official/contentImport.ts`) imports files lying on the machine, again and again, as a named account and without an import row: `DatasetImportService` through `ImportExportModuleDependencies.datasets`. Places: a ruleset's workbench and the official library (administrators, set up when missing), the account's library, a campaign.
- Every kind of a marketplace package (`PACKAGE_CONTENT_FILES`, so classes, species and features too), no links between content.
- Run option `dataset` of the runner: entries are known by origin only, never by name (**ids never change between runs**; translations lie in `asset.translations` of the same entry); overwriting brings tags (added, never taken away), licence and pictures along; a file the campaign holds already (sha256) is assigned instead of stored again.
- After a run `asset_origins.synced_seq` is the history's newest entry. Content with a later one (`CHANGED`), archived or deleted content and copies without `synced_seq` (`UNKNOWN`: an import in the app, a killed run) stay and are reported; `--overwrite` writes over all but archived ones. A run with an unchanged file writes nothing.
- Content a newer file no longer holds stays.
- **In the app** (`content_type` `dataset`, `DATASET_IMPORT_TYPE`): the same import of a ZIP or JSON uploaded through the campaign import routes (parts into storage, S3 multipart where configured). Only administrators, only into a workbench or the official library (`CampaignImportsService.assertDatasetPlace`: 403 `datasetNotAllowed` when announcing, checked again by the worker as the uploading account).
  - The check runs `DatasetImportService.importArchive` with `check` and stores `preview.dataset` (`DatasetSummary`: counts of created/updated, kept entries with reason and fields, `overwritable`, refused entries, notes; lists cut at 500 with `total`); `preview.entries` stays empty.
  - Confirming takes `strategy` `SKIP` or `OVERWRITE` (= `--overwrite`; `COPY` 400), no `actions`; the write stores `result.dataset` (with `unchanged`), marks `synced_seq` and deletes the file. A full space is `storageFull`.
  - Before its first entry the write stores its plan as `options.actions`. A run again goes on with that plan and the journal (see Limits and safety): entries it was to create and that are there now are overwritten, so what the cut-off run left half done is completed; what it skipped stays skipped.

## Updates

- Tables `official_releases`, `content_installs`; columns `asset_origins.install_id`/`synced_seq`.
- A campaign notes every package it took over as an install (`ContentUpdatesService.recordDone` when an import is done: the official package per ruleset, a marketplace package per package, with the version). Its copies belong to the install with the history's sequence at that time (`HistoryPort.latestAssetSequences`), so later history entries are the campaign's own changes (`assetFieldsChangedAfter`, baselines left out).
- Official versions are released by administrators (`official` module, `ImportExportModuleDependencies.updates.release`): a release freezes the ruleset's workbench (else its global content) as a ZIP (`official/<ruleset>/<release>.zip`, `CampaignExportBuilder.writeOfficialPackage`).
- Shared media: a release's pictures, sounds and files become shared media (`MediaImportService.freezeShared`: one `media_files` row of `scope` `SYSTEM` per file (sha256 + type), key `official/media/<id><ext>`, with variants; every campaign reads them, no quota counts them, cleanup leaves the prefix alone). Campaigns taking the version over refer to the shared file instead of storing a copy (`CampaignImportRunner`: records of `scope` `SYSTEM` the app holds are attached, not stored); exports of a campaign carry the shared files it uses.
- New campaigns take the newest ready release (without one the content as it is now, install without version).
- Official content into an existing campaign: `POST /campaigns/:campaignId/official-content` (`importExport.import`, 202, 409 `noOfficialContent`/`importRunning`), a `package` import (`isOfficialPackage`) checked and confirmed in the drawer, copies released to players:
  - of the newest release, without one of the content as it is now (`storage_key` empty, read from the workbench in check and write, its pictures frozen as shared media first);
  - body `kind` (`OFFICIAL_CONTENT_KINDS`, column `only_kind`): only that kind with everything its entries name (`withOnlyKind`; classes with subclasses, species with variants);
  - body `assetIds` (≤200 official ids, column `only_asset_ids`, wins over `kind`): only those pieces with what belongs to them and what they name (`withOnlyAssets`, `narrowOfficial`); `GET …/official-content?kind=` lists one kind to choose from (read from the workbench as it is now, `held` where the campaign holds a copy by origin or by the origin the workbench copy carries);
  - as often as wanted: entries the campaign holds are found by origin and skipped, so only what is missing comes. The install keeps the version first noted.
- Announcing: a released official version and an approved marketplace version (`updates.announce` in the approving action; the marketplace registers itself as `PackageUpdateSource`) record `import-export.version.released`. Durable `OfferContentUpdateHandler` writes a `CONTENT_UPDATE` letter (params with the version's note, the version held and how many entries are `added`/`changed`/`removed`, null when the files can't be compared) to the game master of every non-archived campaign holding an older version (push and mail per the `marketplace` channel; a version older than the one held after a revoked approval offers nothing; logs `contentUpdate.offered`).
- Routes:
  - `GET /campaigns/:campaignId/content-updates` (`importExport.import`): installs with `installed` and `available`;
  - `POST …/content-updates/:installId` (202, an import `content_type` `update` of the newest version's file; 409 `noUpdate`, `importRunning`);
  - `POST …/content-origins` (`importExport.origins`, every member, ≤100 asset ids, `READS_ONLY`): where readable content came from with `versionLabel`, `changed` only for game masters/editors.
- The update's check (`describeUpdate`, every kind but settings and the game's state):
  - compares each entry with the version held (`update.change` `NEW`/`CHANGED` with `sourceFields`, null without the old file/`UNCHANGED`) and the campaign's own changes (`localChanges`);
  - suggests (`suggested`, over the strategy unless an entry's action is chosen): new created, changed overwritten unless changed here too, the rest skipped;
  - `preview.dropped` names copies whose entry the new version left out (they stay); `preview.update` `from`/`to`.
- Created official content comes released.
- Release and version files are never deleted by imports.
- For the marketplace: `PackageSnapshots` (a version's frozen file), `ImportExportModuleDependencies.packages.ownRuleContent`, `ImportExportModuleDependencies.updates.campaignsHolding`, `ImportWriter.rulesetIds` (imports into a library give rule content the export's ruleset).
