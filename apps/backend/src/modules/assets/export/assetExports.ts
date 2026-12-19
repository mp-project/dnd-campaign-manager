import { and, eq, inArray, isNull } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import {
  campaignRows,
  type ExportContext,
  type ExportSystemReference,
  type ImportExportModuleDependencies,
} from "#src/modules/import-export/index";
import {
  assetFamilies,
  assetReferences,
  assetRulesets,
  assets,
  assetTranslations,
} from "#src/modules/assets/domain/entities/AssetsTable";
import type { AssetTranslationRow } from "#src/modules/assets/domain/repository/AssetTranslationsRepository";
import { portable } from "#src/modules/assets/service/AssetTranslations";
import type { RulesetModuleDependencies } from "#src/modules/ruleset/index";

/** What every exported content record carries as `asset`: its name, status and release, and its texts in other languages. */
async function assetPart(context: ExportContext, assetIds: readonly string[]): Promise<ReadonlyMap<string, unknown>> {
  const wanted = new Set(assetIds);
  const rows = await campaignRows(context.db, assets, context.campaignId);
  const translations = new Map<string, AssetTranslationRow[]>();

  for (const row of (await campaignRows(context.db, assetTranslations, context.campaignId)) as AssetTranslationRow[]) {
    translations.set(row.assetId, [...(translations.get(row.assetId) ?? []), row]);
  }

  return new Map(
    rows
      .filter((row) => wanted.has(row.id as string))
      .map((row) => [
        row.id as string,
        {
          type: row.assetType,
          title: row.title,
          slug: row.slug,
          summary: row.summary,
          status: row.status,
          releasedToPlayers: row.releasedToPlayers,
          rulesetPolicy: row.rulesetPolicy,
          sourceReference: row.sourceReference,
          license: row.license,
          language: row.language,
          translations: portable(translations.get(row.id as string) ?? []),
          createdAt: row.createdAt,
          updatedAt: row.updatedAt,
        },
      ]),
  );
}

/** What the exported content refers to through the reference index. */
async function referencedAssets(context: ExportContext, assetIds: readonly string[]): Promise<string[]> {
  const exported = new Set(assetIds);
  const source = alias(assets, "source");
  const rows = await context.db
    .selectDistinct({ id: assetReferences.targetAssetId, sourceId: assetReferences.sourceAssetId })
    .from(assetReferences)
    .innerJoin(source, eq(source.id, assetReferences.sourceAssetId))
    .where(context.campaignId === null ? isNull(source.campaignId) : eq(source.campaignId, context.campaignId));

  return rows.filter((row) => exported.has(row.sourceId)).map((row) => row.id);
}

/**
 * The global content among ids: type and slug, family code and rulesets (code and edition), so
 * another campaign finds its own copy instead of an id.
 */
function systemAssetDescriber(rulesets: RulesetModuleDependencies["service"]) {
  return async (context: ExportContext, assetIds: readonly string[]): Promise<ExportSystemReference[]> => {
    const rows = await context.db
      .select({
        assetId: assets.id,
        assetType: assets.assetType,
        slug: assets.slug,
        title: assets.title,
        family: assetFamilies.code,
        rulesetId: assetRulesets.rulesetId,
      })
      .from(assets)
      .leftJoin(assetFamilies, eq(assetFamilies.id, assets.assetFamilyId))
      .leftJoin(assetRulesets, eq(assetRulesets.assetId, assets.id))
      .where(and(eq(assets.scope, "SYSTEM"), inArray(assets.id, [...assetIds])));
    const rulesetIds = [...new Set(rows.flatMap((row) => (row.rulesetId ? [row.rulesetId] : [])))];
    const codes = new Map(
      await Promise.all(
        rulesetIds.map(async (id) => {
          const { ruleset } = await rulesets.loadAggregate(context.db, id);

          return [id, { code: ruleset.code, editionYear: ruleset.editionYear }] as const;
        }),
      ),
    );
    const byId = new Map<string, ExportSystemReference>();

    for (const row of rows) {
      const entry: ExportSystemReference = byId.get(row.assetId) ?? {
        assetId: row.assetId,
        assetType: row.assetType,
        slug: row.slug,
        title: row.title,
        family: row.family,
        rulesets: [],
      };
      const ruleset = row.rulesetId ? codes.get(row.rulesetId) : undefined;

      if (ruleset) entry.rulesets.push(ruleset);
      byId.set(row.assetId, entry);
    }

    return [...byId.values()].sort((a, b) => a.assetType.localeCompare(b.assetType) || a.slug.localeCompare(b.slug));
  };
}

/** Content's identity travels with each record (`asset`); global content it names, by code. */
export function registerAssetExports(
  importExport: ImportExportModuleDependencies,
  rulesets: RulesetModuleDependencies["service"],
): void {
  importExport.exports.registerAssetPart({ module: "assets", key: "asset", tables: ["assets", "asset_translations"], of: assetPart });
  importExport.exports.registerReferencedAssets({ module: "assets", of: referencedAssets });
  importExport.exports.describeSystemAssetsWith(systemAssetDescriber(rulesets));
}
