import { CreateAssetLinkSchema } from "#src/modules/asset-links/domain/dto/CreateAssetLinkDto";
import { AssetLinkBaseSchema } from "#src/modules/asset-links/domain/dto/BaseAssetLinkDto";
import { warnFallback } from "#core/log/warnFallback";
import type { ImportExportModuleDependencies } from "#src/modules/import-export/index";
import type { CreateAssetLinkUseCase } from "#src/modules/asset-links/useCase/CreateAssetLinkUseCase";

/**
 * Links of `asset-links.json` (relations of persons, members of factions, related content), as
 * part of a whole campaign or a package once both ends are there; each through the link rules of
 * its relation.
 */
export function registerLinkPart(importExport: ImportExportModuleDependencies, create: CreateAssetLinkUseCase): void {
  importExport.imports.registerCampaignPart({
    module: "asset-links",
    file: "asset-links",
    schema: CreateAssetLinkSchema.extend({ sourceAssetId: AssetLinkBaseSchema.shape.sourceAssetId }),
    references: [{ path: "sourceAssetId", names: "ASSET", types: [] }, { path: "targetAssetId", names: "ASSET", types: [] }],
    async write(writer, records, refs) {
      let written = 0;
      let failed = 0;

      for (const record of records) {
        const source = refs.asset(record.sourceAssetId);
        const target = refs.asset(record.targetAssetId);

        // An end that didn't come along: skipped (its own failure, if any, is reported with it).
        if (!source || !target) continue;
        // Both ends were in the campaign already (an update, a duplicate kept): its links stay its own.
        if (!refs.created(record.sourceAssetId) && !refs.created(record.targetAssetId)) continue;
        try {
          await create.execute(writer.context, {
            campaignId: writer.campaignId,
            assetId: source,
            command: {
              targetAssetId: target,
              relationType: record.relationType as never,
              label: typeof record.label === "string" ? record.label : undefined,
              sortOrder: typeof record.sortOrder === "number" ? record.sortOrder : undefined,
              metadata: typeof record.metadata === "object" && record.metadata !== null ? (record.metadata as Record<string, never>) : {},
            },
          });
          written += 1;
        } catch (error) {
          // A link its relation refuses (metadata, both ends) stays out; the content stands.
          warnFallback(error, "A link of a campaign import was refused", { campaignId: writer.campaignId });
          failed += 1;
        }
      }

      return { written, failed };
    },
  });
}
