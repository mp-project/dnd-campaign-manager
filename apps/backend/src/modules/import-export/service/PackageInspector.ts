import type { StoragePort } from "#core/storage/port";
import { mentionsIn } from "#core/text/mentions";
import type { CampaignImports, ImportRecord, ImportRefs } from "#src/modules/import-export/imports/CampaignImports";
import { type ImportArchive, isExportId, openImportArchive, referenceKey } from "#src/modules/import-export/imports/ImportArchive";

/** One piece of content of a package file with everything it names. */
type InspectedEntry = {
  assetId: string;
  assetType: string;
  file: string;
  title: string;
  summary: string | null;
  /** Content its fields name, at the field's path (a list's entry with its index). */
  references: { assetId: string; path: string }[];
  /** Mentions in its texts: `assetId` null for a person (`user`), else the content's id. */
  mentions: { assetId: string | null; type: string; name: string; path: string }[];
  /** Records of other data files that belong to it (a monster's stat block in `actors`). */
  related: { file: string; id: string }[];
};

/** What a package file holds and how its content hangs together, for reviewing it. */
export type PackageInspection = {
  /** The campaign the manifest names (name, description, ruleset). */
  campaign: ImportArchive["campaign"];
  /** Every data file of the file with every record, as it is written. */
  files: { name: string; records: ImportRecord[] }[];
  /** Every file besides the data the ZIP holds (pictures, music), by its path. */
  media: { path: string; sizeBytes: number }[];
  entries: InspectedEntry[];
  /** Links people set between content of the file. */
  links: { sourceAssetId: string; targetAssetId: string; relationType: string; label: string | null }[];
  /** Global content the file describes instead of holding it: the adopting campaign takes its own copy. */
  official: { assetId: string; assetType: string; title: string }[];
};

const LINK_FILE = "asset-links";

/**
 * Reads a package's file (export format) as its import would: every entry through its kind's
 * import command, so what it names is exactly what an import would look for.
 */
export class PackageInspector {
  constructor(
    private readonly storage: StoragePort,
    private readonly imports: CampaignImports,
    private readonly isDataFile: (name: string) => boolean,
  ) {}

  /** The package's file opened for reading its pictures and music; `close` gives back its temporary copy. */
  open(storageKey: string): Promise<ImportArchive> {
    return openImportArchive(this.storage, storageKey, "application/zip", this.isDataFile);
  }

  async inspect(storageKey: string): Promise<PackageInspection> {
    const archive = await this.open(storageKey);

    try {
      const rowAssets = new Map<string, string>();

      for (const [file, records] of archive.files) {
        for (const record of records) {
          if (typeof record.id === "string" && isExportId(record.assetId)) rowAssets.set(`${file}:${record.id}`, record.assetId);
        }
      }
      const entries: InspectedEntry[] = [];

      for (const [file, records] of archive.files) {
        const definition = this.imports.find(file);

        if (!definition) continue;
        for (const record of records) {
          if (!isExportId(record.assetId)) continue;
          entries.push(this.entryOf(file, definition.assetType, record, rowAssets, (other, match) => (archive.files.get(other) ?? []).find(match), (runRefs) => {
            definition.toCommand(record, runRefs);
          }));
        }
      }

      return {
        campaign: archive.campaign,
        files: [...archive.files].map(([name, records]) => ({ name, records })),
        media: archive.mediaPaths().map((path) => ({ path, sizeBytes: archive.media(path)?.sizeBytes ?? 0 })),
        entries: entries.sort((first, second) => first.file.localeCompare(second.file) || first.title.localeCompare(second.title)),
        links: (archive.files.get(LINK_FILE) ?? []).flatMap((record) =>
          typeof record.sourceAssetId === "string" && typeof record.targetAssetId === "string"
            ? [
                {
                  sourceAssetId: record.sourceAssetId,
                  targetAssetId: record.targetAssetId,
                  relationType: typeof record.relationType === "string" ? record.relationType : "RELATED_TO",
                  label: typeof record.label === "string" ? record.label : null,
                },
              ]
            : [],
        ),
        official: archive.systemReferences.flatMap((reference) =>
          isExportId(reference.assetId) ? [{ assetId: reference.assetId, assetType: reference.assetType, title: reference.title ?? reference.slug }] : [],
        ),
      };
    } finally {
      await archive.close();
    }
  }

  private entryOf(
    file: string,
    assetType: string,
    record: ImportRecord,
    rowAssets: ReadonlyMap<string, string>,
    find: (file: string, match: (record: ImportRecord) => boolean) => ImportRecord | undefined,
    run: (refs: ImportRefs) => void,
  ): InspectedEntry {
    const asset = (record.asset ?? {}) as Record<string, unknown>;
    const references = new Map<string, { assetId: string; path: string }>();
    const mentions: InspectedEntry["mentions"] = [];
    const related = new Map<string, { file: string; id: string }>();
    const name = (path: string, value: unknown) => {
      if (typeof value !== "string" || value === "") return;
      const assetId = referenceKey(value);

      if (assetId !== record.assetId) references.set(`${path}:${assetId}`, { assetId, path });
    };
    const refs: ImportRefs = {
      asset: (path, value) => {
        name(path, value);
        return null;
      },
      assets: (path, values) => {
        (Array.isArray(values) ? values : []).forEach((value, index) => name(`${path}.${index}`, value));
        return [];
      },
      row: (path, rowId) => {
        name(path, rowAssets.get(`${file}:${String(rowId)}`));
        return null;
      },
      rowIn: (other, path, rowId) => {
        name(path, rowAssets.get(`${other}:${String(rowId)}`));
        return null;
      },
      names: isExportId,
      misfit: () => {},
      related: (other, match) => {
        const found = find(other, match);

        if (found) {
          collectMentions(found, other, mentions);
          if (typeof found.id === "string") related.set(`${other}:${found.id}`, { file: other, id: found.id });
        }
        return found;
      },
    };

    try {
      run(refs);
    } catch {
      // A record its own import can't read names nothing; the import of the package reports it.
    }
    collectMentions(record, "", mentions);

    return {
      assetId: record.assetId as string,
      assetType,
      file,
      title: typeof asset.title === "string" ? asset.title : "",
      summary: typeof asset.summary === "string" ? asset.summary : null,
      references: [...references.values()],
      mentions,
      related: [...related.values()],
    };
  }
}

/** The mentions in every text of a record, with their path. */
function collectMentions(value: unknown, path: string, into: InspectedEntry["mentions"]): void {
  if (typeof value === "string") {
    for (const mention of mentionsIn(value)) {
      into.push({ assetId: mention.type === "user" ? null : referenceKey(mention.id), type: mention.type, name: mention.name, path });
    }
  } else if (Array.isArray(value)) {
    value.forEach((item, index) => collectMentions(item, path ? `${path}.${index}` : String(index), into));
  } else if (value !== null && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) collectMentions(item, path ? `${path}.${key}` : key, into);
  }
}
