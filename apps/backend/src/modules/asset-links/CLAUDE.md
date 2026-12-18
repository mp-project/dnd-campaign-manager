# asset-links (backend module)

Links (`asset_links`): relations people set between assets (tracked `assetLink`).

- Link routes are open to every member: `AssetsService.assertCanWriteAsset` (authors for authored content, GM/editors otherwise), and the target must be readable (`assertReadableBy`, 404).
- Modules register relations (`service.relations.register`), usage providers and edit routes through `AssetLinksModuleDependencies.service` and call `createLink`/`updateLink`/`removeLink` inside their action.
- **A new relation needs an entry in `VALID_METADATA` in `tests/integration/asset-links.http.test.ts`.**
- A `blocksTargetArchive` link blocks archiving (checked at the end of every archiving action on the final state).
- Symmetric relations (`AssetRelationDefinition.symmetric`, e.g. `FACTION_RELATIONSHIP`): stored once whichever asset is the source; a reverse duplicate is 409 by the unique index `asset_links_symmetric_unique_idx`.
- `AssetLinksService.linksOfRelation` gives a relation's links in both directions.
- Usages show links, provider items and `typedUsages` from the index (`type` `<its type>_<kind>`, `editRoute` only for those who may edit).
- Kernel guards registered here: the archive guard and the delete guard (409 `blockingUsages` while any link, referrer, archived ones too, or usage provider names the asset).
