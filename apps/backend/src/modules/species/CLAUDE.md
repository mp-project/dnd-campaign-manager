# species (backend module)

`SPECIES` and its variants `SPECIES_VARIANT` (`kind: "RULE"`; table `species_variants`, own assets/history under `…/species/:speciesId/variants`). Follows the rule module pattern in `apps/backend/CLAUDE.md` (Module patterns).

## Variants

- A variant is released with its species (`releasedWith`: active variant of an active released species). Its own `releasedToPlayers` says whether it goes along (default true for custom variants; false = "Nur SL"), so releasing a species releases its active variants.
- Archiving a variant is "deactivating" in the UI: nobody chooses it anew, also while characters use it (`archivableWhileUsed`: content of a `usesContent` type doesn't block archiving, those keep it; other referrers still do).
- `POST …/variants/:variantId/purge` deletes one for good only while nothing uses or links it:
  - `AssetsService.deleteBase` (archived assets too) runs the kernel's delete guards (`registerDeleteGuard`);
  - asset-links refuses with 409 `blockingUsages` while any link, referrer (archived ones too) or usage provider names the asset;
  - the history of the deleted rows becomes unreadable.
- Catalog filter `variantAssetId` finds the species of a variant.
- Content under a parent: variants keep their own write use cases (not the content kit's).

## Rules

- Grant keys are unique across species and variants (deactivated variants keep theirs).
- Active variants block archiving the species; a species change breaking variants is 409.
- Lock order: species asset (share), then row (`SpeciesRepository.lockSpecies`); creating a variant takes both before its insert. Granted features are share-locked on writes.
- Edition rules:
  - from 2024 no grants raising/setting ability scores (`raisesAbilityScore`);
  - never features using class level (`usesClassLevel`);
  - enforced later via `forbids` `USES_CLASS_LEVEL`/`RAISES_ABILITY_SCORE` (`FEATURE_PROPERTIES`).
- `toPlayerGrants` is the one player filter.
- Unparsable variants are left out; an unparsable species is 409 on read.

## Catalog and fork

- `POST …/catalog/species/:id/fork` copies a species with every non-archived variant the campaign may use: codes kept, statuses kept, the copy unreleased, variants keeping whether they go with it, pictures of both copied.
- Filters `size`/`creatureType` take several values, `assetId` finds a search hit.

## For other modules

- Character modules use `SpeciesModuleDependencies` (`service`, `variants`, `selection`) with the full view and pass their `tx` as `db`.
- Realtime: `PublishSpeciesChangesHandler` (resource `species`).
