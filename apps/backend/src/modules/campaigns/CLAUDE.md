# campaigns (backend module)

Campaigns, their plan limit, the containers of other kinds (workbench, official campaign, library), copies between library and campaign, archiving and purging. Tracked `campaign`.

## Kinds and state

- Game state `status` (`PREPARING`, `ACTIVE`, `PAUSED`, `COMPLETED`) is separate from `archivedAt`; archiving keeps the status.
- `kind` is `CAMPAIGN`, `WORKBENCH` or `OFFICIAL` (see official) or `LIBRARY`.
- The slug is only the readable part of the address (`<short id>-<slug>`, only the id counts): not unique, derived from the name (accents folded, `ß` → `ss`, `kampagne` when nothing Latin is left) and following it on rename unless a slug is sent.

## Plan limit

- Active campaigns per owner are limited by `campaigns.active` (archived ones don't count, their files do count towards storage).
- Create and restore need a free place: 409 `details.reason` `campaignLimit`, advisory lock per owner; `CampaignPlanLimits`.
- Over the limit (downgrade) the owner's chosen campaigns (`kept_campaigns`, `GET`/`PUT /me/writable-campaigns`) stay writable, then the oldest; the rest are `readOnly: "PLAN_LIMIT"` in campaign responses.
- Plan changes (`subscriptions.plan.changed`) and choices send realtime `campaign` to the members.
- Archiving, restoring or purging a campaign while the owner is at the limit announces the owner's campaigns like a plan change (`AnnounceFreedPlacesHandler`).

## Routes

- `DELETE /campaigns/:campaignId` archives (read-only, idempotent), `POST …/restore` restores (409 if not archived); both GM only.
- `GET /campaigns?archived=true`. List items carry `memberCount` and `members` (the first five, game master first, for the dashboard's avatars).

## Creating a campaign

- Needs an existing, active ruleset (archived: 409 `rulesetArchived`; share-locked in the create action).
- `officialContent` (default true) asks for the official package.
- `officialPackages` (≤10 package ids) asks for official content packages the administrators offer to new campaigns of the ruleset's edition:
  - marketplace's create step `takeAlong`: 409 `packageNotOffered` with `packageIds` otherwise;
  - queued through `ImportExportModuleDependencies.packages.queueImports` behind the base package (see import-export).
- Steps other modules register (`CampaignsModuleDependencies.registerCreateStep`) run in the create action.
- Rulesets are written only through the official module (`RulesetModuleDependencies.writes`, administrators; others read `GET /ruleset`).
- A ruleset that campaigns (archived ones too) or global content name can't be deleted: 409 `rulesetInUse` with `campaigns`/`content` counts; modules register what they count with `RulesetService.registerUsage`.

## Library (8.4)

- One container per account (`campaigns_library_owner_unique_idx`), set up on first use by `POST /me/library` (`campaigns.library`; 201 new, 200 existing; 409 `noRuleset` without an active ruleset). `GET /me/library` answers `{ library }`, null before.
- Owned by the account, without official content. Its id is the campaign id of the content routes, so modules need no own routes.
- It is in no campaign list, search, count or plan limit (`countActiveOwned`/`listActiveOwnedRanked` count only `CAMPAIGN`, never read-only `PLAN_LIMIT`), takes no invitations (409 `library`), has no support view; only the owner and administrators get in.
- Its content names its own rulesets:
  - `AssetLifecycle`: `rulesetIds` taken for library assets on create and update; RESTRICTED without ids takes the library's ruleset as default; campaign assets keep refusing them; subclasses and species variants take their parent's.
  - `CampaignRoleFacts.kind` and `CampaignAccessPort.findKind` tell modules where they are.
  - `AssetsService.namesOwnRulesets` says whether content names its own rulesets (global and library), `rulesetsOfContent`/`rulesetsOfContents` which (null: neutral), so rule checks (reference coverage, feat categories, edition rules) judge library content by its own rulesets.
  - Imports into a library (`ImportWriter.rulesetIds`) give rule content the export's ruleset.

## Copies between library and campaign (8.4b)

- `POST /campaigns/:campaignId/marketplace/library-copies` (`marketplace.adopt`; `assetIds` of the account's library or a bundle's `packageId`):
  - only into a `CAMPAIGN`, else 409 `packageKind`; content whose rulesets miss the campaign's is 409 `rulesetMismatch` with `assetIds`;
  - keeps one private package per selection: a new version is built when none exists or the library changed since (`marketplace_package_versions.source_sequence`, the history's newest sequence of the selection) and answers `PREPARING`; else `STARTED` with the import (an update of the campaign's install of it, or a first adoption).
- `POST …/marketplace/library-saves` (`marketplace.publish`, 202) builds the selection in the request and starts an import of it into the account's library (logs `campaignImport.savedToLibrary`).
- Content-update answers carry `libraryChanged` (library content changed since the version held).
- Pilot kind: items.

## Purge

- `POST /campaigns/:campaignId/purge` (`campaigns.purge`, GM/admins, archived or not) deletes for good in one transaction: body `confirmName` must be the current name (400 `details.reason` `confirmName`).
- **Every module with rows of a campaign registers a step** (`CampaignsModuleDependencies.purge.register`, code in the module's `purge/` folder, where ESLint allows direct deletes of tracked tables).
- Order: steps in reverse registration order, then the history (`HistoryPort.deleteCampaignHistory`), outbox, runtime state, memberships, campaign; cascades take settings, letters, shares.
- Storage objects go after commit (media step; leftovers swept by `media:cleanup`).
- Logs `campaign.deleted` (kept like security events).
- Every other member gets a `CAMPAIGN_DELETED` letter (no `campaignId`, name in `params`), written in the purge transaction because nothing is left to look up afterwards. Deleted with its owner's account (`discard` with `reason: "accountDeleted"`), the letter, mail and push say so instead of naming the owner (`params.reason`).
- The event `campaigns.campaign.deleted` (`memberIds`, `letterIds`, recorded after the outbox purge) makes former members leave and reload; durable `InformFormerMembersHandler` claims each letter once (`notifications.announced_at`), then announces, pushes and mails it per `notificationChannels.campaignDeleted` (failures reported, not thrown).
- The actor and accounts whose invitation letters went with the campaign hear it over realtime as well.
- `tests/integration/campaigns.purge.http.test.ts` checks that no table with `campaign_id` keeps a row (seed `tests/helpers/fullCampaign.ts`, shared with the history rights test).
