import { type Readable, Transform } from "node:stream";

import { ZipFile } from "yazl";

import { type ContentLicense, type ContentLicenseCount, countLicenses } from "#core/content/license";
import type { StoragePort } from "#core/storage/port";
import { type Mention, replaceMentionsDeep } from "#core/text/mentions";
import type {
  CampaignExports,
  ExportContext,
  ExportRecord,
  ExportRequest,
  ExportSystemReference,
} from "#src/modules/import-export/exports/CampaignExports";

/** Name of the format in `manifest.json`; the import refuses other names and newer versions. */
const CAMPAIGN_EXPORT_FORMAT = "questaria.campaign-export";
const CAMPAIGN_EXPORT_FORMAT_VERSION = 1;

/** The campaign as the manifest names it. */
type ExportedCampaign = {
  name: string;
  description: string | null;
  ruleset: { code: string; editionYear: number };
};

type CampaignExportManifest = {
  format: typeof CAMPAIGN_EXPORT_FORMAT;
  formatVersion: number;
  exportedAt: string;
  campaign: ExportedCampaign;
  includeMedia: boolean;
  files: { name: string; path: string; module: string; content: boolean; records: number }[];
  mediaFiles: number;
  systemReferences: ExportSystemReference[];
};

type BuiltCampaignExport = {
  counts: Record<string, number>;
  files: number;
  records: number;
  mediaFiles: number;
  sizeBytes: number;
  /** The licences its content is under. */
  licenses: ContentLicenseCount[];
};

type Progress = (done: number, total: number) => void;

/** What of a campaign a marketplace package holds; an export holds everything. */
export type ExportSelection = {
  /** Data files that stay out (a campaign package leaves the game's state behind). */
  skipFiles?: ReadonlySet<string>;
  /** The records that go along; a file left without records stays out. */
  keep?(file: string, record: ExportRecord): boolean;
  /** The media files that go along, by id. */
  mediaIds?: ReadonlySet<string>;
  /** Global content the manifest describes, instead of what the records name. */
  systemReferences?: ExportSystemReference[];
  /**
   * Mentions only of what the file holds (its content, the global content it describes): the others,
   * and every mention of a person, become their plain name (a package for strangers).
   */
  containedMentions?: boolean;
  /** The licence of content stating none of its own (the package author's choice). */
  license?: ContentLicense | null;
};

/** Who wrote a row and which state it had in the campaign it came from: meaningless anywhere else. */
const DROPPED_KEYS = new Set(["campaignId", "version", "deletedAt", "createdBy", "updatedBy"]);

/** A row as it leaves: without campaign, version, deletion and the accounts that wrote it. */
function exportedRecord(row: ExportRecord): ExportRecord {
  return Object.fromEntries(Object.entries(row).filter(([key]) => !DROPPED_KEYS.has(key)));
}

/** The licence a content record leaves under; one stating none takes `fallback`. */
function licensed(record: ExportRecord, fallback: ContentLicense | null): ContentLicense | null {
  const asset = record.asset as { license?: ContentLicense | null } | undefined;

  if (!asset) return null;
  asset.license ??= fallback;
  return asset.license;
}

/**
 * Builds the ZIP file of an export straight into storage: `manifest.json`, one `data/<name>.json`
 * per registered file, and with media every attached file under `media/`. Data files are read
 * first (one step each), then the media files stream through one at a time, so neither the whole
 * file nor more than one picture is held in memory.
 */
export class CampaignExportBuilder {
  constructor(
    private readonly exports: CampaignExports,
    private readonly storage: StoragePort,
  ) {}

  /**
   * What an export would hold now, without building it: records per data file (the same rows and
   * rules as the export) and the media files with their size.
   */
  async preview(request: ExportRequest & { campaignId: string }): Promise<{ counts: Record<string, number>; mediaFiles: number; mediaBytes: number }> {
    const context = await this.contextOf({ ...request, includeMedia: true });
    const counts: Record<string, number> = {};

    for (const file of this.exports.files()) counts[file.name] = (await file.rows(context)).length;

    const attachments = (await Promise.all(this.exports.attachments().map((definition) => definition.list(context)))).flat();

    return {
      counts,
      mediaFiles: attachments.length,
      mediaBytes: attachments.reduce((sum, attachment) => sum + attachment.sizeBytes, 0),
    };
  }

  /**
   * The official package for one ruleset: the records of the chosen files, as an export would write
   * them, of the content in `assetIds` (chosen by the caller) and the rows belonging to it (a
   * monster's stat block), each with its asset parts: global content (`campaignId` null) or a
   * workbench's. Nothing is stored; the import or a release builds from it.
   */
  async officialPackage(
    db: ExportContext["db"],
    files: ReadonlySet<string>,
    assetIds: ReadonlySet<string>,
    campaignId: string | null,
  ): Promise<Map<string, ExportRecord[]>> {
    const request = { db, campaignId, actorId: "", includeMedia: false };
    const context: ExportContext = campaignId
      ? await this.contextOf({ ...request, campaignId })
      : { ...request, hiddenAssetIds: new Set() };
    const data = new Map<string, ExportRecord[]>();

    for (const file of this.exports.files()) {
      if (!files.has(file.name)) continue;
      const records = (await file.rows(context)).filter((row) => assetIds.has(row.assetId as string)).map(exportedRecord);

      if (records.length > 0) data.set(file.name, records);
    }
    await this.attachParts(context, [...data].filter(([name]) => this.isContentFile(name)).flatMap(([, records]) => records));

    return data;
  }

  private isContentFile(name: string): boolean {
    return this.exports.files().some((file) => file.name === name && file.content);
  }

  private async attachParts(context: ExportContext, records: readonly ExportRecord[]): Promise<void> {
    const assetIds = [...new Set(records.map((record) => record.assetId as string))];
    const parts = await Promise.all(
      this.exports.assetParts().map(async (part) => [part.key, await part.of(context, assetIds)] as const),
    );

    for (const record of records) {
      for (const [key, values] of parts) {
        const value = values.get(record.assetId as string);

        if (value !== undefined) record[key] = value;
      }
    }
  }

  /** The context an export of the campaign reads with (content another player keeps private stays out). */
  async contextOf(request: ExportRequest & { campaignId: string }): Promise<ExportContext> {
    const hidden = await Promise.all(this.exports.hiddenAssets().map((definition) => definition.of(request)));

    return { ...request, hiddenAssetIds: new Set(hidden.flat()) };
  }

  async build(
    request: ExportRequest & { campaignId: string },
    input: { key: string; campaign: ExportedCampaign; exportedAt: Date },
    onProgress: Progress,
    selection: ExportSelection = {},
  ): Promise<BuiltCampaignExport> {
    const context = await this.contextOf(request);
    const files = this.exports.files().filter((file) => !selection.skipFiles?.has(file.name));
    const mediaIds = selection.mediaIds;
    const attachments = context.includeMedia
      ? (await Promise.all(this.exports.attachments().map((definition) => definition.list(context))))
          .flat()
          .filter((attachment) => !mediaIds || mediaIds.has(attachment.path.split("/")[1] ?? ""))
      : [];
    const total = files.length + attachments.length;
    let done = 0;
    const step = () => {
      done += 1;
      onProgress(done, total);
    };

    onProgress(done, total);

    const data: { name: string; module: string; content: boolean; records: ExportRecord[] }[] = [];
    const contentAssetIds = new Set<string>();

    for (const file of files) {
      const rows = await file.rows(context);
      const kept = selection.keep ? rows.filter((row) => selection.keep?.(file.name, row)) : rows;

      if (selection.keep && kept.length === 0) {
        step();
        continue;
      }
      const records = kept.map(exportedRecord);

      if (file.content) {
        for (const record of records) {
          if (typeof record.assetId === "string" && !context.hiddenAssetIds.has(record.assetId)) {
            contentAssetIds.add(record.assetId);
          }
        }
      }
      data.push({ name: file.name, module: file.module, content: Boolean(file.content), records });
      step();
    }

    const assetIds = [...contentAssetIds];

    await this.attachParts(
      context,
      data.filter((entry) => entry.content).flatMap((file) => file.records.filter((record) => contentAssetIds.has(record.assetId as string))),
    );

    const licenses = countLicenses(
      data
        .filter((file) => file.content)
        .flatMap((file) => file.records)
        .map((record) => licensed(record, selection.license ?? null)),
    );
    const systemReferences = selection.systemReferences ?? (await this.exports.systemReferences(context, assetIds));

    if (selection.containedMentions) {
      const named = new Set([...contentAssetIds, ...systemReferences.map((reference) => reference.assetId)]);
      const to = (mention: Mention) => (mention.type !== "user" && named.has(mention.id) ? mention.id : null);

      for (const file of data) file.records = file.records.map((record) => replaceMentionsDeep(record, to));
    }
    const manifest: CampaignExportManifest = {
      format: CAMPAIGN_EXPORT_FORMAT,
      formatVersion: CAMPAIGN_EXPORT_FORMAT_VERSION,
      exportedAt: input.exportedAt.toISOString(),
      campaign: input.campaign,
      includeMedia: context.includeMedia,
      files: data.map((file) => ({
        name: file.name,
        path: `data/${file.name}.json`,
        module: file.module,
        content: file.content,
        records: file.records.length,
      })),
      mediaFiles: attachments.length,
      systemReferences,
    };

    const sizeBytes = await this.writeZip(input.key, manifest, data, attachments, step);

    const counts = Object.fromEntries(data.map((file) => [file.name, file.records.length]));

    return {
      counts: { ...counts, media: attachments.length },
      files: data.length,
      records: data.reduce((sum, file) => sum + file.records.length, 0),
      mediaFiles: attachments.length,
      sizeBytes,
      licenses,
    };
  }

  /**
   * Writes the official package of a ruleset as a file in the export format, so a release of it is
   * frozen like a marketplace version. Its pictures and music are shared files of the app: named in
   * `media-files`, their bytes stay out.
   */
  async writeOfficialPackage(input: {
    key: string;
    campaign: ExportedCampaign;
    data: ReadonlyMap<string, ExportRecord[]>;
    exportedAt: Date;
  }): Promise<{ sizeBytes: number; counts: Record<string, number> }> {
    const modules = new Map(this.exports.files().map((file) => [file.name, file.module]));
    const data = [...input.data].map(([name, records]) => ({ name, module: modules.get(name) ?? "", content: this.isContentFile(name), records }));
    const manifest: CampaignExportManifest = {
      format: CAMPAIGN_EXPORT_FORMAT,
      formatVersion: CAMPAIGN_EXPORT_FORMAT_VERSION,
      exportedAt: input.exportedAt.toISOString(),
      campaign: input.campaign,
      includeMedia: false,
      files: data.map((file) => ({ name: file.name, path: `data/${file.name}.json`, module: file.module, content: file.content, records: file.records.length })),
      mediaFiles: 0,
      systemReferences: [],
    };
    const sizeBytes = await this.writeZip(input.key, manifest, data, [], () => {});

    return { sizeBytes, counts: Object.fromEntries(data.map((file) => [file.name, file.records.length])) };
  }

  /** Streams the ZIP straight into storage; answers its size. */
  private async writeZip(
    key: string,
    manifest: CampaignExportManifest,
    data: readonly { name: string; records: ExportRecord[] }[],
    attachments: readonly { path: string; storageKey: string }[],
    step: () => void,
  ): Promise<number> {
    const zip = new ZipFile();
    let sizeBytes = 0;
    // Counts what passes on to storage (a `data` listener would let bytes flow before the upload reads).
    const output = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        sizeBytes += chunk.length;
        callback(null, chunk);
      },
    });
    // A file that can't be read fails the whole export instead of leaving the upload waiting.
    zip.on("error", (error: Error) => output.destroy(error));
    zip.outputStream.pipe(output);

    const upload = this.storage.put({ key, stream: output, contentType: "application/zip" });

    zip.addBuffer(json(manifest), "manifest.json");
    for (const file of data) zip.addBuffer(json(file.records), `data/${file.name}.json`);
    for (const attachment of attachments) {
      // Pictures and music are compressed already.
      zip.addReadStreamLazy(attachment.path, { compress: false }, (callback) => {
        this.storage.getStream(attachment.storageKey).then(
          (stream: Readable) => {
            stream.once("end", step);
            callback(null, stream);
          },
          (error: Error) => callback(error, undefined as unknown as Readable),
        );
      });
    }
    zip.end();
    await upload;

    return sizeBytes;
  }
}

function json(value: unknown): Buffer {
  return Buffer.from(JSON.stringify(value, null, 2), "utf8");
}
