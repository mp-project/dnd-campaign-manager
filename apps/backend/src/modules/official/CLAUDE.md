# official (backend module)

The official content in the app (`src/modules/official`): no table, administrators only, permission `official.manage`.

## Workbench

- Every ruleset may have a **workbench**: a campaign of `kind` `WORKBENCH` owned by the system account, set up with the ruleset's current official content (`POST /official/workbenches`, 409 `workbenchExists`).
- System account: `UsersService.systemAccountId()`, a `users` row of system role `SYSTEM`, created when missing, unlimited entitlements through `registerUnlimited`.
- Every administrator keeps the official rule content and monsters there with the app's editors (administrators pass a campaign's rights).
- Workbenches stay out of campaign lists and the ruleset's campaign count, take no invitations (409 `workbench`) and send no letters when purged; they keep rule content and monsters, the base package.

- Filled from files with `npm run content:import` (`contentImport.ts`; see `import-export`).

## Official library

- `GET`/`POST /official/library` (201 new, 200 existing, 409 `noRuleset`): the system account's library, where administrators keep edition-free official content (story content of every kind; rule content naming its rulesets) and publish it as official packages.
- `CampaignsService.isOfficialContainer`: workbench, official campaign or the system account's library; `findExportedCampaign` answers `official`.

## Official campaigns

- `kind` `OFFICIAL`, any number, `GET`/`POST /official/campaigns` (name, description, ruleset, `officialContent`): adventures of the system account kept the same way (no players, invitations 409 `workbench`, no limit, no letters on purge) and published as official campaign packages.
- They keep a ruleset to write in, but their packages are edition-free unless they bring rule content of their own.

## Offered packages

- `PUT /official/packages/:packageId/offered` (`{ offered }`, through `MarketplaceModuleDependencies.offers`; 409 `notOfferable` unless an official public content package) marks a package offered to new campaigns.

## Ruleset routes under `/official`

- `GET rulesets`: every ruleset with workbench, newest version, `usage`.
- `POST`/`PATCH`/`DELETE rulesets[/:rulesetId]`: create with level and spell slot tables; change texts and status with `expectedVersion`; delete while unused, 409 `rulesetInUse`.
- `GET rulesets/:rulesetId/changes`: what the next version changes against the newest one, compared by `origin`.
- `GET`/`POST rulesets/:rulesetId/releases` (409 `labelTaken`, `noOfficialContent`).
- `GET releases/:releaseId/file`.
