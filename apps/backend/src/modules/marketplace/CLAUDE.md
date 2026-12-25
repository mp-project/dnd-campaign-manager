# marketplace (backend module)

Packages others adopt, and the account's library. No content type; untracked tables `marketplace_packages`, `marketplace_package_versions`, `marketplace_reports`, `marketplace_adoptions`. Library containers and the copy routes' rules on the campaign side: `../campaigns/CLAUDE.md`.

## Packages and versions

- `kind` `CONTENT`: chosen content of a campaign.
  - What it names comes along; official content it names is only described as `systemReferences`, so the adopting campaign takes its own copy.
  - Links come along only where both ends do (`PACKAGE_PART_FILES`, created on adopting where an end is new); the selection counts the others as `droppedLinks`.
- `kind` `CAMPAIGN`: the whole campaign without the game's state.
- Packages of either kind keep only mentions of what they hold or describe: others, and people's, become their plain name (`ExportSelection.containedMentions`).
- A version is a frozen file in the export format (`PackageSnapshots` in import-export, `storageKey`), built by the worker after submitting (durable `BuildPackageVersionHandler`: `BUILDING` → `IN_REVIEW`, or `FAILED`).
- Licences: a `PUBLIC` version needs the author's own `license` (never the SRD; a new version keeps the previous one's, else 409 `licenseRequired`). The build stamps it on every piece stating none and counts what the file holds (`licenses`, shown on the package's page); `PRIVATE` entries need none. Every `PUBLIC` version also needs `rightsConfirmed: true` (the author holds the rights and keeps to law and terms; else 409 `rightsUnconfirmed`), stored as `rights_confirmed_at`; the publish dialog asks for it each time.
- Others see a package only through its newest `APPROVED` version (`listed_version_id`), so a version in review or `REJECTED` changes nothing they see.
- A version's file stays while imports may read it; purging the source campaign keeps packages (`source_campaign_id` null).
- Languages: `language` is the one its texts are written in; a version's `translations` hold title, summary and description in further languages (never its own; left out, a new version keeps the previous one's). Answers carry them beside the originals (list: title and summary; page: with `descriptionHtml`), and `language=` and `q` match them too (through the listed version, so the admin website's listing copy stays as it was). The build keeps the content's own translations: `contents[].translations[lang].names` (same order as `names`), previews' `translations` (name, summary, description; null where the original stands), pictures' `translations` (their names).
- Edition: a package's `editionYear` (package and version) comes from the rule content it brings of its own (`ImportExportModuleDependencies.packages.ownRuleContent`: the selection's rule content, or a whole campaign's without copies of official content), through `AssetsService.rulesetsOfContents`: one edition when all of it has one, else null (every edition: story content only, edition-free or several editions). `rulesetCode` stays the source's.

## Routes

- `POST /campaigns/:campaignId/marketplace/selection`: what a choice of `assetIds` takes along (`included`, `official`, `refused`).
- `POST /campaigns/:campaignId/marketplace/packages`: submit a new package or, with `packageId`, a new version (`title`, `summary`, `description`, `language` `de`/`en`, `tags`, `label`, `changelog`); 202; campaign owner only (`marketplace.publish`), allowed while read-only. 409 reasons:
  - `packageLimit` (entitlement `marketplace.packages`: published packages, Free 1/Plus 10/Pro 50; library entries don't count);
  - `kindChanged`, `versionPending`, `labelTaken`, `contentUnavailable` with `assetIds`.
- `GET /marketplace/packages`: keyset pages; `q`, `kind`, `language` (several), `editionYear`, `tag`, `sort` `popular` (by `adoptionCount`, default)/`updated`/`name`; `official=true` filters official packages, `offered=true` official content packages offered to new campaigns (`offeredOnCreate`).
- `GET /marketplace/packages/:packageId` (404 for packages others can't see).
- `DELETE …/:packageId` deletes an own package or library entry for good, after commit its files and covers:
  - versions and adoptions go too, a version in review included; reports stay (`package_id` null, `package_title` keeps the reported name);
  - campaigns that took it over keep their copies without updates; imports still reading its file fail;
  - frees its place in the limit; logs `marketplacePackage.deleted`;
  - `withdrawn_at` of older packages is only read, nothing sets it.
- `POST …/:packageId/reports`: `reason` `COPYRIGHT`/`OFFENSIVE`/`SPAM`/`BROKEN`/`OTHER`, `text`; once per account (409 `alreadyReported`, `ownPackage`); only listed for reviewers, nothing hides by itself.
  - Reports (DSA notices) keep the package's title (`package_title`) and outlive the package and the reporter's account (`reporter_id` null).
  - The report records `marketplace.report.received`; the admin website decides it (`decision` `NO_ACTION`/`ACTION_TAKEN`, `resolved_at`) and records `marketplace.report.decided` with an optional `note`. `InformReporterHandler` (durable) writes the reporter a letter for each (`MARKETPLACE_REPORT_RECEIVED`, `MARKETPLACE_REPORT_DECIDED`, channel `marketplace`, no push); the decision letter always names the ways to object (six months, info@questaria.de, courts).
  - Scheduled task `marketplace.reports.retention` (daily) deletes decided reports a year after the decision, those with a measure at the end of the third year after it (Europe/Berlin); open reports stay.
- `GET /me/marketplace/packages`: own packages with every version, `usage` of the package limit and `storage` (account bytes used, the library's share, the plan's `media.accountBytes`).
- Answers carry `official`, versions `publishedBy` (who submitted them), origins `source.official`; list items `contentCount`; list and page `usedIn` (the viewer's campaigns they lead or edit, not archived, holding an install of the package: `ImportExportModuleDependencies.updates.campaignsHolding`, `CampaignsService.listLedBy`).
- Changes send `marketplace` to the author.

## Cover, pictures, previews

- Cover: submitting names `coverMediaId` (a picture of the campaign whose display variant is ready, else 409 `coverUnavailable`; null none; left out on a new version keeps the cover before). The worker freezes a WebP copy next to the file (`cover_key`, removed with a rejected version).
- Answers carry `cover` (`url`, `expiresInSeconds`): a signed storage link, else public `GET /marketplace/covers/:token` (`LinkSigner`, `#core/storage/linkSigner`, the HMAC links media uses too; the token's tag 0 is the cover, n the n-th picture).
- Pictures: the worker also freezes the covers of the content a version holds (`pictures`: `file`, `name`, key `<version>-picture-<n>.webp`):
  - only ready display variants, never originals;
  - at most 12 per kind and 60 in all, the author's `pictureAssetIds` (stored as `picture_order`) first, the rest by kind and name;
  - `PackageContents.assetIds` names which content;
  - a version without a cover shows its first picture instead.
- Previews: the build keeps previews of the first 20 per kind by name (`PackagePreviews`):
  - per kind the values that tell what it is as codes and numbers (`facts`: a spell's level, range, area, damage dice and save; an item's category, rarity, damage, armor class; a monster's challenge, type, armor class, hit points, speed; a person's role, species, place …);
  - the description with mentions as plain names; `secret` only as a flag; game master notes and secrets never.
- For a whole campaign `overview` (challenge and quest level range, quests by kind, encounters, the plot's size; column of its own).
- The page answers `pictures` with links, `version.contents[].entries` (description rendered) and `overview`.
- Rejecting a version (admin website) removes its pictures too.

## Adopting

- Adopting starts an import of the listed version (`campaign_imports.package_version_id`, `content_type` `package`, checked and confirmed like an uploaded file); an account counts once per package in `adoptionCount`.
- A content package: `POST /campaigns/:campaignId/marketplace/adoptions` (GM/editors, `marketplace.adopt`).
- A campaign package as a new campaign: `POST /marketplace/packages/:packageId/adoptions` (`marketplace.adoptCampaign`, like `/me/campaign-imports`).
- The other way is 409 `packageKind`.
- The create step `takeAlong` checks official packages chosen with a new campaign (409 `packageNotOffered` with `packageIds`, see `../campaigns/CLAUDE.md`).

## Official packages

- A package submitted from a workbench or an official campaign (`from_workbench`, never `PRIVATE`: 409 `visibilityChanged`) is `official`: it counts toward no limit, skips review (built → `APPROVED`, listed and announced at once), and every administrator adds versions to it or withdraws it (`GET /me/marketplace/packages` lists them for administrators).
- The admin website marks other public packages `official` (a mark only).
- Offers to new campaigns go through `MarketplaceModuleDependencies.offers` (official module's `PUT /official/packages/:packageId/offered`).
- `MarketplaceModuleDependencies.official`: `generate` (packages made from official content, `submit` with the content's cover key), `renew` (new versions with a release), `candidates` (one kind with its single packages); described in `../official/CLAUDE.md`.

## Review

- Reviewers decide in the admin website (`docs/admin-website.md`): it writes the decision (version status and reason, the package's listing or lock) and records `marketplace.package.decided` (on a new listing also `import-export.version.released`) in the outbox.
- Durable `InformPackageAuthorHandler` reloads the author's pages and, but for `unlocked`, writes letters `MARKETPLACE_APPROVED`/`_REJECTED`/`_REVOKED`/`_LOCKED` with push and mail per the `marketplace` channel. Rejections, withdrawn approvals and locks restrict content: mail and letter add a fixed statement of reasons (Art. 17 DSA: terms of use or law, decided by a person, objection within six months to info@questaria.de, courts). `tests/helpers/marketplaceDecisions.ts` stands in for the admin website in tests.
- Writes the admin website's review shows (submitting, building, reporting, withdrawing) call `notifyAdminChange` (`#core/events/adminChanges`, PostgreSQL channel `admin_changes`, references only) in their transaction; the admin website listens (`AdminChangeListener`, kernel) and updates its pages live.

## Library (8.3)

- A package with `visibility` `PRIVATE` (chosen when submitting a new package, kept by its versions: 409 `visibilityChanged`) is an entry of its author's library.
- Its versions skip review (built → `APPROVED`, listed and offered as updates at once, no letter).
- It never appears in `GET /marketplace/packages`; its page, adoption and reports answer 404 to everybody but the author (`findListed` with the viewer).
- Library entries count toward the account's storage instead of `marketplace.packages`: their built files are summed in through `MediaModuleDependencies.accountStorage` (`register`, `findUsage`, `findLimit`, `lock`, `assertFits`; the media quota's owner lock). Saving into a full storage is 413 `STORAGE_QUOTA_EXCEEDED`, and a built version that no longer fits fails as `storageFull` (file removed).
- Update and origin answers name such a source with `library: true`.
- Copies between library and campaigns (`…/marketplace/library-copies`, `…/marketplace/library-saves`): `../campaigns/CLAUDE.md`.
