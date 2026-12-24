import { z } from "zod";

import { CreateAssetLinkSchema } from "#src/modules/asset-links/domain/dto/CreateAssetLinkDto";
import { AssetLinkBaseSchema } from "#src/modules/asset-links/domain/dto/BaseAssetLinkDto";
import { warnFallback } from "#core/log/warnFallback";
import type { ImportExportModuleDependencies } from "#src/modules/import-export/index";
import type { AssetRelationRegistry } from "#src/modules/asset-links/service/AssetRelationRegistry";
import type { CreateAssetLinkUseCase } from "#src/modules/asset-links/useCase/CreateAssetLinkUseCase";

const LinkRecordSchema = CreateAssetLinkSchema.extend({ sourceAssetId: AssetLinkBaseSchema.shape.sourceAssetId });

/** One alternative per relation with its metadata; read once every module registered its relations. */
function linkRecordSchema(relations: AssetRelationRegistry) {
  return z.union(
    relations.list().map((relation) => {
      const metadata = relation.metadataSchema;
      const ends = [relation.sourceTypes, relation.targetTypes].map((types) => (types === "ANY" ? "any content" : types.join("/")));

      return LinkRecordSchema.extend({
        relationType: z.literal(relation.type).describe(`From ${ends[0]} to ${ends[1]}`),
        metadata: metadata.safeParse({}).success ? metadata.optional() : metadata,
      });
    }),
  );
}

/**
 * Links of `asset-links.json` (relations of persons, members of factions, related content), as
 * part of a whole campaign or a package once both ends are there; each through the link rules of
 * its relation.
 */
export function registerLinkPart(importExport: ImportExportModuleDependencies, create: CreateAssetLinkUseCase, relations: AssetRelationRegistry): void {
  importExport.imports.registerCampaignPart({
    module: "asset-links",
    file: "asset-links",
    get schema() {
      return linkRecordSchema(relations);
    },
    references: [{ path: "sourceAssetId", names: "ASSET", types: [] }, { path: "targetAssetId", names: "ASSET", types: [] }],
    async write(writer, records, refs) {
      let written = 0;
      const refused: { name: string; error: unknown }[] = [];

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
          await refs.written(record.id);
          written += 1;
        } catch (error) {
          // A link its relation refuses (metadata, both ends) stays out; the content stands.
          warnFallback(error, "A link of a campaign import was refused", { campaignId: writer.campaignId });
          refused.push({ name: [record.sourceAssetId, record.targetAssetId].map((id) => refs.nameOf(id) ?? "?").join(" → "), error });
        }
      }

      return { written, failed: refused.length, refused };
    },
  });
}
