import { createReadStream } from "node:fs";
import { PassThrough, type Readable } from "node:stream";

import yauzl, { type Entry, type ZipFile } from "yauzl";

import type { StoragePort } from "#core/storage/index";
import { nameBasedUuid, RFC_UUID_PATTERN } from "#core/uuid";
import type { ImportFailure } from "#src/modules/import-export/domain/CampaignImport";
import type { ImportRecord, SystemReference } from "#src/modules/import-export/imports/CampaignImports";

export const IMPORT_FORMAT = "questaria.campaign-export";
export const IMPORT_FORMAT_VERSION = 1;

/** Ids written by hand (`"ort-turm"`) become uuids in this namespace, the same for every file. */
const REFERENCE_NAMESPACE = "8f3d2c1b-4a5e-4b7c-9d8e-2a1b3c4d5e6f";

/**
 * The asset id a file means by an id: an export's uuid as it is, a hand-written id (any other
 * text, unique in the file) as a uuid derived from it, so an entry and every reference to it agree.
 * Only an RFC uuid counts as an export's: a uuid-shaped id an AI made up (`1111…`) is no id this
 * app hands out, and would fail every answer naming it.
 */
export function referenceKey(value: string): string {
  return isExportId(value) ? value : nameBasedUuid(REFERENCE_NAMESPACE, `ref:${value}`);
}

/** Whether a value is an id as this app writes it into an export (an RFC uuid). */
export function isExportId(value: unknown): value is string {
  return typeof value === "string" && RFC_UUID_PATTERN.test(value);
}

/**
 * Gives every hand-written entry its asset id: its `assetId` or else its `id` (any text) as a
 * `referenceKey`. Entries of an export carry uuids and stay as they are. Two entries meaning the
 * same id would be one for every reference: the file is refused.
 */
function keyHandWrittenEntries(files: ReadonlyMap<string, ImportRecord[]>): void {
  const seen = new Set<string>();

  for (const records of files.values()) {
    for (const record of records) {
      if (typeof record.asset !== "object" || record.asset === null) continue;
      if (isExportId(record.assetId)) continue;
      const alias = typeof record.assetId === "string" && record.assetId ? record.assetId : typeof record.id === "string" && record.id ? record.id : null;

      if (!alias) continue;
      const key = referenceKey(alias);

      if (seen.has(key)) throw new ImportFileError("ids", `Two entries share the id "${alias}"`);
      seen.add(key);
      record.assetId = key;
    }
  }
}

/**
 * What one import reads of data at most, every data file together (pictures don't count): the
 * worker holds it parsed in memory while it writes, a few times its size. More is `tooLarge`.
 */
const MAX_IMPORT_DATA_BYTES = 24 * 1024 * 1024;

/**
 * Objects and lists the data may hold together, counted before parsing: many small ones (`[{},{},…]`)
 * cost far more memory parsed than their bytes. More is `tooLarge`.
 */
const MAX_IMPORT_DATA_STRUCTURES = 250_000;

/** The import file could not be read as what it should be; its code becomes the import's failure. */
export class ImportFileError extends Error {
  constructor(
    readonly failure: ImportFailure,
    message: string,
  ) {
    super(message);
  }
}

/** The campaign as an export's manifest names it. */
type ArchiveCampaign = { name: string; description: string | null; ruleset: { code: string; editionYear: number } | null };

/** A file the ZIP holds besides the data (a picture), with its size before it is opened. */
type ArchiveMedia = { sizeBytes: number; open(): Promise<Readable> };

/**
 * An import file opened for reading: the data files (records per file name), the media files a
 * ZIP holds by their path, and `close` to give back what it holds (the temporary copy of a ZIP).
 */
export type ImportArchive = {
  files: ReadonlyMap<string, ImportRecord[]>;
  /** The campaign an export names (manifest `campaign`); null when the file doesn't say. */
  campaign: ArchiveCampaign | null;
  /** Global content the file names (an export's manifest, or a template's own list). */
  systemReferences: readonly SystemReference[];
  media(path: string): ArchiveMedia | null;
  /** Paths of every media file the ZIP holds. */
  mediaPaths(): string[];
  close(): Promise<void>;
};

/**
 * Opens an import file of the storage. A JSON file is the template's format (`format`,
 * `formatVersion`, `files` with records per data file); a ZIP is an export (`manifest.json`,
 * `data/<file>.json`, `media/…`), read where it lies in pieces (`StoredZipReader`), so neither
 * memory nor the disk of the worker ever holds the whole file.
 */
export async function openImportArchive(
  storage: StoragePort,
  key: string,
  mimeType: string,
  isDataFile: (name: string) => boolean,
): Promise<ImportArchive> {
  if (mimeType === "application/json") return readJsonArchive(await storage.getStream(key), isDataFile);

  const size = (await storage.stat(key)).contentLength;

  if (!size) throw new ImportFileError("format", "The file is no ZIP file");
  const zip = await zipOf(yauzl.fromRandomAccessReaderPromise(new StoredZipReader(storage, key, size), size, ZIP_OPTIONS));

  try {
    return await readZip(zip, isDataFile, async () => zip.close());
  } catch (error) {
    zip.close();
    throw error;
  }
}

const ZIP_OPTIONS = { lazyEntries: true, autoClose: false, strictFileNames: false } as const;

/** Reads of this size or less (the directory, the header before each file) come from cached blocks of 64 KiB. */
const SMALL_READ_BYTES = 16 * 1024;
const BLOCK_BYTES = 64 * 1024;
const CACHED_BLOCKS = 16;

/**
 * A ZIP in the storage as yauzl reads it: by ranges. The directory and the small header before
 * each file come from small blocks kept for a while (one request instead of thousands), every
 * file's own bytes from a range of their own, streamed through.
 */
class StoredZipReader extends yauzl.RandomAccessReader {
  private readonly blocks = new Map<number, Promise<Buffer>>();

  constructor(
    private readonly storage: StoragePort,
    private readonly key: string,
    private readonly size: number,
  ) {
    super();
  }

  override _readStreamForRange(start: number, end: number): Readable {
    const out = new PassThrough();
    const fill =
      end - start <= SMALL_READ_BYTES
        ? this.cached(start, end).then((bytes) => {
            out.end(bytes);
          })
        : this.storage.getRange(this.key, start, end).then((stream) => {
            stream.once("error", (error) => out.destroy(error));
            stream.pipe(out);
          });

    fill.catch((error: unknown) => out.destroy(error instanceof Error ? error : new Error(String(error))));
    return out;
  }

  private async cached(start: number, end: number): Promise<Buffer> {
    const first = Math.floor(start / BLOCK_BYTES);
    const last = Math.floor((end - 1) / BLOCK_BYTES);
    const parts: Buffer[] = [];

    for (let block = first; block <= last; block += 1) parts.push(await this.block(block));
    const joined = Buffer.concat(parts);

    return joined.subarray(start - first * BLOCK_BYTES, end - first * BLOCK_BYTES);
  }

  private block(index: number): Promise<Buffer> {
    const known = this.blocks.get(index);

    if (known) {
      this.blocks.delete(index);
      this.blocks.set(index, known);
      return known;
    }
    const start = index * BLOCK_BYTES;
    const loading = this.storage.getRange(this.key, start, Math.min(this.size, start + BLOCK_BYTES)).then(readBytes);

    loading.catch(() => this.blocks.delete(index));
    this.blocks.set(index, loading);
    for (const oldest of this.blocks.keys()) {
      if (this.blocks.size <= CACHED_BLOCKS) break;
      this.blocks.delete(oldest);
    }
    return loading;
  }
}

async function readBytes(stream: Readable): Promise<Buffer> {
  const chunks: Buffer[] = [];

  for await (const chunk of stream) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as string));
  return Buffer.concat(chunks);
}

/** A ZIP that yauzl can't open is the person's wrong file, not our failure. */
async function zipOf(opening: Promise<ZipFile>): Promise<ZipFile> {
  try {
    return await opening;
  } catch {
    throw new ImportFileError("format", "The file is no ZIP file");
  }
}

/** Opens an import file lying on this machine (`.json`, else a ZIP), read where it is. */
export function openLocalImportArchive(path: string, isDataFile: (name: string) => boolean): Promise<ImportArchive> {
  return path.toLowerCase().endsWith(".json")
    ? readJsonArchive(createReadStream(path), isDataFile)
    : openZipArchive(path, isDataFile, async () => {});
}

async function readJsonArchive(stream: Readable, isDataFile: (name: string) => boolean): Promise<ImportArchive> {
  const budget = new DataBudget();
  const value = assertFormat(parseJson(await readText(stream, budget), budget));
  const files = dataFilesOfJson(value, isDataFile);

  keyHandWrittenEntries(files);

  return {
    files,
    campaign: campaignOf(value),
    systemReferences: systemReferencesOf(value),
    media: () => null,
    mediaPaths: () => [],
    close: async () => {},
  };
}

async function openZipArchive(path: string, isDataFile: (name: string) => boolean, release: () => Promise<void>): Promise<ImportArchive> {
  const zip = await openZip(path);

  try {
    return await readZip(zip, isDataFile, async () => {
      zip.close();
      await release();
    });
  } catch (error) {
    zip.close();
    throw error;
  }
}

function openZip(path: string): Promise<ZipFile> {
  return zipOf(yauzl.openPromise(path, ZIP_OPTIONS));
}

async function readZip(zip: ZipFile, isDataFile: (name: string) => boolean, close: () => Promise<void>): Promise<ImportArchive> {
  const entries = await listEntries(zip);
  const byName = new Map(entries.map((entry) => [entry.fileName, entry]));
  const manifest = byName.get("manifest.json");
  const budget = new DataBudget();

  if (!manifest) throw new ImportFileError("format", "The ZIP file has no manifest");
  const manifestValue = assertFormat(parseJson(await readEntry(zip, manifest, budget), budget));
  const systemReferences = systemReferencesOf(manifestValue);

  // Only data files an import knows are read (an unknown one would only cost memory); the sizes
  // the ZIP states are checked before anything is opened, what is read is counted again.
  const dataEntries = entries.flatMap((entry) => {
    const name = /^data\/([a-z0-9-]+)\.json$/.exec(entry.fileName)?.[1];

    return name && isDataFile(name) ? [{ name, entry }] : [];
  });

  budget.expect(dataEntries.reduce((sum, { entry }) => sum + entry.uncompressedSize, 0));

  const files = new Map<string, ImportRecord[]>();

  for (const { name, entry } of dataEntries) files.set(name, recordsOf(parseJson(await readEntry(zip, entry, budget), budget)));

  keyHandWrittenEntries(files);

  return {
    files,
    campaign: campaignOf(manifestValue),
    systemReferences,
    mediaPaths: () => entries.filter((entry) => entry.fileName.startsWith("media/") && !entry.fileName.endsWith("/")).map((entry) => entry.fileName),
    media: (path) => {
      const entry = byName.get(path);

      return entry && path.startsWith("media/")
        ? { sizeBytes: entry.uncompressedSize, open: () => zip.openReadStreamPromise(entry) }
        : null;
    },
    close,
  };
}

function listEntries(zip: ZipFile): Promise<Entry[]> {
  return new Promise((resolve, reject) => {
    const entries: Entry[] = [];

    zip.on("entry", (entry: Entry) => {
      entries.push(entry);
      zip.readEntry();
    });
    zip.once("end", () => resolve(entries));
    zip.once("error", () => reject(new ImportFileError("format", "The ZIP file is damaged")));
    zip.readEntry();
  });
}

async function readEntry(zip: ZipFile, entry: Entry, budget: DataBudget): Promise<string> {
  budget.expect(entry.uncompressedSize);

  return readText(await zip.openReadStreamPromise(entry), budget);
}

/**
 * The data one import may read: bytes of every data file together and the objects and lists they
 * hold. Exceeding either is `tooLarge`, before the worker parses (and holds) what it can't afford.
 */
class DataBudget {
  private bytes = 0;
  private structures = 0;

  /** A size known before reading (the ZIP's stated size); refused at once when it can't fit. */
  expect(bytes: number): void {
    if (this.bytes + bytes > MAX_IMPORT_DATA_BYTES) throw tooLarge();
  }

  read(bytes: number): void {
    this.bytes += bytes;
    if (this.bytes > MAX_IMPORT_DATA_BYTES) throw tooLarge();
  }

  /** Counts `{` and `[` outside strings: what parsing would make objects and lists of. */
  count(text: string): void {
    let inString = false;

    for (let index = 0; index < text.length; index += 1) {
      const code = text.charCodeAt(index);

      if (inString) {
        if (code === 92) index += 1; // backslash: skip what it escapes
        else if (code === 34) inString = false;
      } else if (code === 34) inString = true;
      else if (code === 123 || code === 91) {
        this.structures += 1;
        if (this.structures > MAX_IMPORT_DATA_STRUCTURES) throw tooLarge();
      }
    }
  }
}

function tooLarge(): ImportFileError {
  return new ImportFileError("tooLarge", "The import holds more data than one import may read");
}

async function readText(stream: Readable, budget: DataBudget): Promise<string> {
  const chunks: Buffer[] = [];

  for await (const chunk of stream) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as string);

    try {
      budget.read(buffer.length);
    } catch (error) {
      stream.destroy();
      throw error;
    }
    chunks.push(buffer);
  }

  return Buffer.concat(chunks).toString("utf8");
}

function parseJson(text: string, budget: DataBudget): unknown {
  budget.count(text);
  try {
    return JSON.parse(text) as unknown;
  } catch {
    // Not JSON at all: the person chose the wrong file; the import says so.
    throw new ImportFileError("format", "The file is no JSON");
  }
}

function assertFormat(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || (value as Record<string, unknown>).format !== IMPORT_FORMAT) {
    throw new ImportFileError("format", "The file is no export of this app");
  }
  if ((value as Record<string, unknown>).formatVersion !== IMPORT_FORMAT_VERSION) {
    throw new ImportFileError("version", "The file has a format version this app can't read");
  }

  return value as Record<string, unknown>;
}

function dataFilesOfJson(value: Record<string, unknown>, isDataFile: (name: string) => boolean): Map<string, ImportRecord[]> {
  const files = value.files;

  if (typeof files !== "object" || files === null || Array.isArray(files)) {
    throw new ImportFileError("format", "The file holds no data files");
  }

  return new Map(Object.entries(files).flatMap(([name, records]) => (isDataFile(name) ? [[name, recordsOf(records)] as const] : [])));
}

/** The described global content; entries that don't say what they are stay out. */
function systemReferencesOf(value: Record<string, unknown>): SystemReference[] {
  const list = Array.isArray(value.systemReferences) ? (value.systemReferences as unknown[]) : [];

  return list.flatMap((entry) => {
    if (typeof entry !== "object" || entry === null) return [];
    const { assetId, assetType, slug, family, title } = entry as Record<string, unknown>;

    return typeof assetId === "string" && assetId && typeof assetType === "string" && typeof slug === "string"
      ? [
          {
            assetId: referenceKey(assetId),
            assetType,
            slug,
            family: typeof family === "string" ? family : null,
            ...(typeof title === "string" ? { title } : {}),
          },
        ]
      : [];
  });
}

function recordsOf(value: unknown): ImportRecord[] {
  if (!Array.isArray(value)) throw new ImportFileError("format", "A data file holds no list");

  return value.filter((record): record is ImportRecord => typeof record === "object" && record !== null && !Array.isArray(record));
}

/** The campaign the file names; a name is required, the rest may be missing. */
function campaignOf(value: Record<string, unknown>): ArchiveCampaign | null {
  const campaign = value.campaign;

  if (typeof campaign !== "object" || campaign === null) return null;
  const { name, description, ruleset } = campaign as Record<string, unknown>;

  if (typeof name !== "string" || name.trim() === "") return null;
  const { code, editionYear } = (typeof ruleset === "object" && ruleset !== null ? ruleset : {}) as Record<string, unknown>;

  return {
    name,
    description: typeof description === "string" ? description : null,
    ruleset: typeof code === "string" && typeof editionYear === "number" ? { code, editionYear } : null,
  };
}
