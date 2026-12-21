import { campaignRows, type ImportExportModuleDependencies, tableFile } from "#src/modules/import-export/index";
import { assetTags, tags } from "#src/modules/tags/domain/entities/TagsTable";

/** The campaign's tags as a file, and each content record's tags by name (`tags`). */
export function registerTagExports(importExport: ImportExportModuleDependencies): void {
  importExport.exports.registerFile(tableFile("tags", "tags", tags));
  importExport.exports.registerAssetPart({
    module: "tags",
    key: "tags",
    tables: ["asset_tags"],
    async of(context, assetIds) {
      const wanted = new Set(assetIds);
      const names = new Map(
        (await campaignRows(context.db, tags, context.campaignId)).map((row) => [row.id as string, row.name as string]),
      );
      const byAsset = new Map<string, string[]>();

      for (const row of await campaignRows(context.db, assetTags, context.campaignId)) {
        const assetId = row.assetId as string;
        const name = names.get(row.tagId as string);

        if (!wanted.has(assetId) || !name) continue;
        byAsset.set(assetId, [...(byAsset.get(assetId) ?? []), name]);
      }

      return byAsset;
    },
  });
}
