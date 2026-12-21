# reputation (backend module)

The group's reputation with factions, persons and places (`src/modules/reputation`, no content type). GM/editors only (`campaignRoleDenial: "notFound"`).

## Scope

- Places only of the kinds `WORLD`, `REGION`, `CITY`, `VILLAGE`, `DISTRICT` (`REPUTATION_LOCATION_TYPES`, via `LocationsModuleDependencies.service.typesOf`, checked when the account is opened).
- Only while the campaign's `reputation.enabled`, else 404 `details.reason` `reputationDisabled`; accounts stay.
- A person's account is separate from its `attitude`.

## Tables

- `reputation_accounts`: one per subject asset, points not stored.
- `reputation_entries`, immutable:
  - `delta` actually applied, `pointsAfter` −100..100;
  - `source` `START`/`MANUAL`/`SHARE`/`QUEST`/`ENCOUNTER`; `note` required for manual changes;
  - `reversesEntryId`; `causedByEntryId` for shares;
  - `sourceAssetId` + `sourceKey` for bookings by content (answered as `sourceAsset` by current name);
  - `sequence` identity ordering under the account's row lock.
- Both tracked (`reputationAccount`, `reputationEntry`): created only, never undone, history hanging off the subject's asset.

## Routes

Under `/campaigns/:campaignId/reputation`:

- `GET/POST accounts`: filter `subjectType` (several), `subjectAssetId`; create with optional start `points` + `note` (either makes a `START` entry); 409 reasons `accountExists`, `subjectMissing`, `subjectType`, `subjectArchived`, `subjectLevel`.
- `GET accounts/:id`: with every entry, newest first.
- `POST accounts/:id/adjust`: `delta` ≠ 0, `note`; cut off at the limits, 409 `atLimit` when nothing changes.
- `POST accounts/:id/entries/:entryId/reverse`: the opposite change, once, checked under the account's lock: 409 `alreadyReversed`/`isReversal`; `atLimit` when the limits would cut it.
- `GET entries?limit=`: newest changes with subject.

## Shares

- A change at a faction books `reputation.sharePercent` (campaign setting 0/10/25/50, default 25; rounded towards zero, nothing below 1) as a `SHARE` entry on the nearest district, city or village with an active account above its seat (`FactionsModuleDependencies.service.seatsOf`); a change at a district books it on its city or village.
- A share at a district passes on to its city; the chain ends there (never regions or worlds).
- Taking a change back takes back its shares (and theirs), cut off at the limits, left out when nothing changes; a share can also be taken back alone.
- Entries name the cause as `causedBy` (subject by current name).

## Answers

- `points`, `tier` (`HOSTILE` ≥ −100, `SUSPICIOUS` ≥ −59, `NEUTRAL` ≥ −19, `RESPECTED` ≥ 20, `ALLIED` ≥ 60), `trend` (last 12 points), `lastEntry`, `reversedByEntryId`.

## Bookings by other modules

- Quests and encounters book through `applySource`/`withdrawSource` (published as `ReputationModuleDependencies`); storylines and sessions follow.
- Every booking takes the campaign's booking lock before an account's row lock, so actions booking several accounts (shares, a quest's subjects) never wait for each other crosswise.

## Events and realtime

- Changes send `reputation` to GMs/editors (`PublishReputationChangesHandler`, also for names of subjects).
- A change moving an account into another tier emits `reputation.account.tierChanged`; durable `NotifyTierChangeHandler` pushes it to the campaign owner unless they made it (`NotificationsService.pushHint`: push without letter, kind `reputationTierChanged` of `notificationChannels`, link to the account via `#core/text/shortId`, the backend's copy of `@dnd/contracts/shortId`).
