import type { ContentLanguage } from "#core/content/language";
import type { ContentLicense, ContentLicenseCount } from "#core/content/license";
import { type ContentTranslations, ContentTranslationsSchema } from "#core/content/translations";
import type { AppDatabase } from "#core/db/pool";
import type { CampaignImportsRepository } from "#src/modules/import-export/domain/repository/CampaignImportsRepository";
import type {
  CampaignExports,
  ExportContext,
  ExportRecord,
  ExportSystemReference,
} from "#src/modules/import-export/exports/CampaignExports";
import type { CampaignImports, ImportRefs } from "#src/modules/import-export/imports/CampaignImports";
import { isExportId, referenceKey } from "#src/modules/import-export/imports/ImportArchive";
import type { CampaignExportBuilder, ExportSelection } from "#src/modules/import-export/service/CampaignExportBuilder";
import {
  overviewOf,
  type PackageOverview,
  type PackagePreview,
  previewOf,
} from "#src/modules/import-export/service/PackagePreviews";

/** A content package holds content of a campaign; a campaign package the whole campaign without the game's state. */
type PackageKind = "CONTENT" | "CAMPAIGN";

/**
 * The kinds a content package may hold: rule content and the world's content. Storylines, notes
 * and the game's state travel only in a campaign package.
 */
export const PACKAGE_CONTENT_FILES: ReadonlySet<string> = new Set([
  "features",
  "spell-lists",
  "spells",
  "items",
  "classes",
  "subclasses",
  "species",
  "species-variants",
  "feats",
  "backgrounds",
  "sounds",
  "playlists",
  "locations",
  "npcs",
  "factions",
  "monsters",
  "quests",
  "encounters",
]);

/** Kinds that come along with the content they belong to (a species' variants). */
const CHILD_FILES: ReadonlySet<string> = new Set(["species-variants"]);

/** What stays behind in a campaign package: who plays and what happened at the table. */
export const GAME_STATE_FILES: ReadonlySet<string> = new Set([
  "characters",
  "character-states",
  "item-instances",
  "sessions",
  "reputation-accounts",
  "reputation-entries",
  "chronicle-entries",
  "game-table-visits",
  "game-table-arrivals",
]);

/** Links people set between content; a content package keeps those whose both ends it holds. */
const LINK_FILE = "asset-links";

/** Rows without content of their own a package (or its update) brings: the links between its content. */
export const PACKAGE_PART_FILES: ReadonlySet<string> = new Set([LINK_FILE]);

/** One piece of content as the selection names it. */
type PackageEntry = { assetId: string; assetType: string; title: string; file: string };

/** What a content package of these assets would hold. */
export type PackageSelection = {
  /** The content that goes along: what was chosen and everything of the campaign it names. */
  included: PackageEntry[];
  /** Official content it names: not part of the package, the adopting campaign takes its own copy. */
  official: PackageEntry[];
  /** Chosen ids that can't go along (not in the campaign, or of a kind packages don't hold). */
  refused: string[];
  /** Links between content going along and content that doesn't: they stay out. */
  droppedLinks: number;
};

/**
 * The package's contents per kind, for its page: how many, their names, the ids of the content by
 * name (the marketplace takes their pictures) and the first by name as previews (older versions
 * have neither).
 */
export type PackageContents = {
  file: string;
  assetType: string;
  count: number;
  names: string[];
  /** `names` in the languages the content is translated into, in the same order (untranslated ones as they are). */
  translations?: Partial<Record<string, { names: string[] }>>;
  assetIds?: string[];
  entries?: PackagePreview[];
}[];

type BuiltPackage = { sizeBytes: number; counts: Record<string, number>; contents: PackageContents; overview: PackageOverview; licenses: ContentLicenseCount[] };

/** Content as a package's page names it. */
type ShownAsset = { title: string; summary: string | null; translations: ContentTranslations };

type Indexed = { file: string; record: ExportRecord; assetType: string; title: string };

/** Names listed per kind on a package's page. */
const NAMES_PER_KIND = 100;
/** Content shown with its values per kind on a package's page. */
const PREVIEWS_PER_KIND = 20;

/**
 * Builds the frozen file of a marketplace package version in the export format, so adopting it is
 * an import: a content package holds the chosen content with everything of the campaign it names
 * (found by running the records through their kinds' import commands, so exactly what an import
 * would look for), official content it names only described (`systemReferences`, the adopting
 * campaign takes its own copy); a campaign package holds the whole campaign without the game's state.
 */
export class PackageSnapshots {
  constructor(
    private readonly exports: CampaignExports,
    private readonly imports: CampaignImports,
    private readonly builder: CampaignExportBuilder,
    private readonly repository: CampaignImportsRepository,
  ) {}

  /** What a content package of the chosen content would hold. */
  async selection(db: AppDatabase, campaignId: string, actorId: string, assetIds: readonly string[]): Promise<PackageSelection> {
    const context = await this.builder.contextOf({ db, campaignId, actorId, includeMedia: false });
    const resolved = await this.resolve(context, assetIds);

    return resolved.selection;
  }

  /** Builds the package's file into storage under `key`. */
  async build(input: {
    db: AppDatabase;
    campaignId: string;
    actorId: string;
    kind: PackageKind;
    assetIds: readonly string[];
    /** The author's licence, for content stating none of its own. */
    license: ContentLicense | null;
    key: string;
    campaign: { name: string; description: string | null; ruleset: { code: string; editionYear: number } };
    builtAt: Date;
  }): Promise<BuiltPackage> {
    const request = { db: input.db, campaignId: input.campaignId, actorId: input.actorId, includeMedia: true };
    let selection: ExportSelection;

    if (input.kind === "CAMPAIGN") {
      selection = { skipFiles: GAME_STATE_FILES, containedMentions: true };
    } else {
      const context = await this.builder.contextOf(request);
      const { records, mediaIds, systemReferences, included } = await this.resolve(context, input.assetIds);

      selection = {
        keep: (file, record) =>
          file === "media-files"
            ? mediaIds.has(record.id as string)
            : file === LINK_FILE
              ? included.has(record.sourceAssetId as string) && included.has(record.targetAssetId as string)
              : records.has(`${file}:${String(record.id)}`),
        mediaIds,
        systemReferences,
        containedMentions: true,
      };
    }

    selection.license = input.license;
    const built = await this.builder.build(request, { key: input.key, campaign: input.campaign, exportedAt: input.builtAt }, () => {}, selection);
    const { contents, overview } = await this.contentsOf(input.db, input.campaignId, input.actorId, built.counts, selection);

    return { sizeBytes: built.sizeBytes, counts: built.counts, contents, overview, licenses: built.licenses };
  }

  /**
   * The content kinds of the built file with their names and previews of the first by name, and
   * what the content adds up to.
   */
  private async contentsOf(
    db: AppDatabase,
    campaignId: string,
    actorId: string,
    counts: Record<string, number>,
    selection: ExportSelection,
  ): Promise<{ contents: PackageContents; overview: PackageOverview }> {
    const context = await this.builder.contextOf({ db, campaignId, actorId, includeMedia: false });
    const rowsByFile = new Map<string, ExportRecord[]>();
    const kept = async (name: string) => {
      const cached = rowsByFile.get(name);

      if (cached) return cached;
      const file = this.exports.files().find((candidate) => candidate.name === name);
      const rows = file && !selection.skipFiles?.has(name) ? (await file.rows(context)).filter((row) => !selection.keep || selection.keep(name, row)) : [];

      rowsByFile.set(name, rows);
      return rows;
    };
    const files = this.exports.files().filter((file) => file.content && this.imports.find(file.name) && counts[file.name] && !selection.skipFiles?.has(file.name));

    for (const file of files) await kept(file.name);
    // Rows previews look into: stat blocks, and places a place lies in.
    const related = new Map<string, Map<string, ExportRecord>>();
    for (const name of ["actors", "locations"]) related.set(name, new Map((await kept(name)).map((row) => [String(row.id), row])));
    const actorsByAsset = new Map((await kept("actors")).map((row) => [String(row.assetId), row]));
    const assets = await this.assetsOf(context, [...rowsByFile.values()].flat().flatMap((row) => (row.assetId ? [row.assetId as string] : [])));
    const lookup = {
      nameOf: (assetId: unknown) => (typeof assetId === "string" ? (assets.get(assetId)?.title ?? null) : null),
      related: (name: string, id: unknown) => related.get(name)?.get(String(id)),
      byAsset: (name: string, assetId: string) => (name === "actors" ? actorsByAsset.get(assetId) : undefined),
    };
    const contents: PackageContents = [];

    for (const file of files) {
      const definition = this.imports.find(file.name);

      if (!definition) continue;
      const rows = (rowsByFile.get(file.name) ?? []).filter((row) => assets.has(row.assetId as string));
      const byName = rows
        .map((row) => ({ row, asset: assets.get(row.assetId as string) as ShownAsset }))
        .sort((first, second) => first.asset.title.localeCompare(second.asset.title));
      const named = byName.slice(0, NAMES_PER_KIND);
      const languages = [...new Set(named.flatMap(({ asset }) => Object.keys(asset.translations)))].sort();

      contents.push({
        file: file.name,
        assetType: definition.assetType,
        count: rowsByFile.get(file.name)?.length ?? 0,
        names: named.map(({ asset }) => asset.title),
        ...(languages.length > 0
          ? {
              translations: Object.fromEntries(
                languages.map((language) => [
                  language,
                  { names: named.map(({ asset }) => asset.translations[language as ContentLanguage]?.title ?? asset.title) },
                ]),
              ),
            }
          : {}),
        assetIds: named.map(({ row }) => row.assetId as string),
        entries: byName.slice(0, PREVIEWS_PER_KIND).map(({ row, asset }) =>
          previewOf(file.name, row, { name: asset.title, summary: asset.summary, translations: asset.translations }, lookup),
        ),
      });
    }

    return { contents, overview: overviewOf(rowsByFile) };
  }

  private async titlesOf(db: AppDatabase, assetIds: readonly string[]): Promise<Map<string, string>> {
    const rows = await this.imports.parts().content.findMany(assetIds, db);

    return new Map([...rows.values()].map((row) => [row.id, row.title]));
  }

  /** Name, short text and translations of content, read through the export's own asset part. */
  private async assetsOf(context: ExportContext, assetIds: readonly string[]): Promise<Map<string, ShownAsset>> {
    const part = this.exports.assetParts().find((candidate) => candidate.key === "asset");
    const found = part ? await part.of(context, [...new Set(assetIds)]) : new Map<string, unknown>();
    const assets = new Map<string, ShownAsset>();

    for (const [assetId, value] of found) {
      const asset = value as { title?: unknown; summary?: unknown; translations?: unknown };
      const translations = ContentTranslationsSchema.safeParse(asset.translations ?? {});

      if (typeof asset.title === "string") {
        assets.set(assetId, {
          title: asset.title,
          summary: typeof asset.summary === "string" ? asset.summary : null,
          translations: translations.success ? translations.data : {},
        });
      }
    }
    return assets;
  }

  /**
   * The chosen content and everything of the campaign it names, followed through the import
   * commands of its kinds; content a kind belongs to brings it along (`CHILD_FILES`), and so do the
   * records of other files its import reads (`related`: a monster's stat block). Copies of official
   * content are described instead of going along.
   */
  private async resolve(context: ExportContext, chosen: readonly string[]) {
    const index = new Map<string, Indexed>();
    const rowAssets = new Map<string, string>();
    const loaded = new Map<string, ExportRecord[]>();
    const load = async (name: string) => {
      const cached = loaded.get(name);

      if (cached) return cached;
      const file = this.exports.files().find((candidate) => candidate.name === name);
      const rows = file ? await file.rows(context) : [];

      loaded.set(name, rows);
      return rows;
    };

    for (const name of PACKAGE_CONTENT_FILES) {
      const definition = this.imports.find(name);

      if (!definition) continue;
      for (const record of await load(name)) {
        if (!isExportId(record.assetId)) continue;
        index.set(record.assetId, { file: name, record, assetType: definition.assetType, title: "" });
        if (typeof record.id === "string") rowAssets.set(`${name}:${record.id}`, record.assetId);
      }
    }
    const titles = await this.titlesOf(context.db, [...index.keys()]);

    for (const [assetId, entry] of index) entry.title = titles.get(assetId) ?? "";

    const origins = await this.repository.findOriginsOf(context.db, [...index.keys()]);
    const described = new Map(
      (await this.exports.describe({ ...context, campaignId: null }, [...new Set(origins.values())])).map((reference) => [reference.assetId, reference]),
    );
    const officialOf = (assetId: string) => {
      const origin = origins.get(assetId);

      return origin ? described.get(origin) : undefined;
    };

    const included = new Set<string>();
    const official = new Set<string>();
    const related = new Set<string>();
    const refused: string[] = [];
    const queue: string[] = [];
    const take = (assetId: string) => {
      if (included.has(assetId)) return;
      included.add(assetId);
      queue.push(assetId);
    };

    for (const assetId of chosen) {
      if (index.has(assetId)) take(assetId);
      else refused.push(assetId);
    }

    /** Asset ids a record names through its kind's import command, with those named as the row it belongs to. */
    const namedBy = async (entry: Indexed) => {
      const named = new Set<string>();
      const parents = new Set<string>();
      const reads = new Set<string>();
      const definition = this.imports.find(entry.file);
      const add = (value: unknown) => {
        if (typeof value === "string" && value !== "") named.add(referenceKey(value));
      };
      const pending: Promise<void>[] = [];
      const refs: ImportRefs = {
        asset: (_path, value) => {
          add(value);
          return null;
        },
        assets: (_path, values) => {
          for (const value of Array.isArray(values) ? values : []) add(value);
          return [];
        },
        row: (_path, rowId) => {
          add(rowAssets.get(`${entry.file}:${String(rowId)}`));
          return null;
        },
        rowIn: (file, _path, rowId) => {
          const assetId = rowAssets.get(`${file}:${String(rowId)}`);

          if (assetId) {
            named.add(assetId);
            parents.add(assetId);
          }
          return null;
        },
        names: isExportId,
        misfit: () => {},
        related: (file, match) => {
          const record = loaded.get(file)?.find(match);

          if (record) reads.add(`${file}:${String(record.id)}`);
          else pending.push(load(file).then((rows) => {
            const found = rows.find(match);

            if (found) reads.add(`${file}:${String(found.id)}`);
          }));
          return record;
        },
      };

      const run = () => {
        try {
          definition?.toCommand(entry.record, refs);
        } catch {
          // A record its own import can't read names nothing; the import of the package reports it.
        }
      };

      run();
      if (pending.length > 0) {
        // A file read for the first time: run again, so what the command takes from it counts.
        await Promise.all(pending.splice(0));
        run();
      }
      return { named, parents, reads };
    };

    const children = new Map<string, string[]>();

    for (const [assetId, entry] of index) {
      if (!CHILD_FILES.has(entry.file)) continue;
      for (const parent of (await namedBy(entry)).parents) children.set(parent, [...(children.get(parent) ?? []), assetId]);
    }

    while (queue.length > 0) {
      const assetId = queue.shift() as string;
      const entry = index.get(assetId) as Indexed;
      const names = await namedBy(entry);

      for (const read of names.reads) related.add(read);
      for (const named of names.named) {
        if (named === assetId) continue;
        if (officialOf(named) && !included.has(named)) official.add(named);
        else if (index.has(named)) take(named);
      }
      for (const child of children.get(assetId) ?? []) take(child);
    }

    const records = new Set<string>(related);

    for (const assetId of included) {
      const entry = index.get(assetId) as Indexed;

      records.add(`${entry.file}:${String(entry.record.id)}`);
    }
    const mediaIds = new Set<string>();
    const media = this.exports.assetParts().find((part) => part.key === "media");

    if (media) {
      for (const assignments of (await media.of(context, [...included])).values()) {
        for (const assignment of Array.isArray(assignments) ? (assignments as ExportRecord[]) : []) {
          if (typeof assignment.mediaId === "string") mediaIds.add(assignment.mediaId);
        }
      }
    }
    const systemReferences: ExportSystemReference[] = [...official].map((assetId) => ({
      ...(officialOf(assetId) as ExportSystemReference),
      assetId,
    }));
    const entryOf = (assetId: string): PackageEntry => {
      const entry = index.get(assetId) as Indexed;

      return { assetId, assetType: entry.assetType, title: entry.title, file: entry.file };
    };
    const byTitle = (first: PackageEntry, second: PackageEntry) => first.title.localeCompare(second.title);
    const droppedLinks = (await load(LINK_FILE)).filter(
      (link) => included.has(link.sourceAssetId as string) !== included.has(link.targetAssetId as string),
    ).length;

    return {
      selection: {
        included: [...included].map(entryOf).sort(byTitle),
        official: [...official].map(entryOf).sort(byTitle),
        refused,
        droppedLinks,
      } satisfies PackageSelection,
      included,
      records,
      mediaIds,
      systemReferences,
    };
  }
}
