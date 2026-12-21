import { assetLinks } from "#src/modules/asset-links/domain/entities/AssetLinksTable";
import { campaignRows, type ImportExportModuleDependencies, tableFile } from "#src/modules/import-export/index";

/** The links between content; links touching content that stays out stay out too. */
export function registerLinkExports(importExport: ImportExportModuleDependencies): void {
  importExport.exports.registerFile(
    tableFile("asset-links", "asset-links", assetLinks, {
      map: (row, context) =>
        context.hiddenAssetIds.has(row.sourceAssetId as string) || context.hiddenAssetIds.has(row.targetAssetId as string)
          ? null
          : row,
    }),
  );
  // Linked global content is named by code, like referenced content.
  importExport.exports.registerReferencedAssets({
    module: "asset-links",
    async of(context, assetIds) {
      const exported = new Set(assetIds);
      const ids: string[] = [];

      for (const row of await campaignRows(context.db, assetLinks, context.campaignId)) {
        if (exported.has(row.sourceAssetId as string)) ids.push(row.targetAssetId as string);
        if (exported.has(row.targetAssetId as string)) ids.push(row.sourceAssetId as string);
      }
      return ids;
    },
  });
}
