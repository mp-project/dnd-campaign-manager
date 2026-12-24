import { randomUUID } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, readdir, rename, rm, stat } from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";

import { StorageError } from "#core/storage/errors";
import {
  type StorageObjectEntry,
  type StorageObjectMetadata,
  type StoragePart,
  type StoragePartInput,
  type StoragePort,
  type StoragePutInput,
} from "#core/storage/port";

type LocalStorageOptions = {
  rootDirectory: string;
  downloadBaseUrl: string;
};

/**
 * Normalizes user-facing storage keys into slash-separated canonical form.
 *
 * @param key Input key potentially containing backslashes or leading slashes.
 * @returns Normalized storage key.
 */
function normalizeStorageKey(key: string): string {
  return key.replace(/\\/g, "/").replace(/^\/+/, "");
}

/**
 * Filesystem-backed StoragePort implementation for local development.
 */
export class LocalStorage implements StoragePort {
  public readonly driver = "local";
  public readonly supportsDirectDownload = false;
  private readonly rootDirectory: string;
  private readonly rootDirectoryWithSep: string;
  private readonly downloadBaseUrl: string;

  constructor(options: LocalStorageOptions) {
    this.rootDirectory = path.resolve(options.rootDirectory);
    this.rootDirectoryWithSep =
      this.rootDirectory.endsWith(path.sep)
        ? this.rootDirectory
        : `${this.rootDirectory}${path.sep}`;
    this.downloadBaseUrl = options.downloadBaseUrl.replace(/\/$/, "");
  }

  /**
   * Resolves a logical storage key to an absolute path inside the configured root.
   *
   * @param key Storage key provided by callers.
   * @returns Absolute filesystem path inside rootDirectory.
   */
  private resolveKeyPath(key: string): string {
    const normalizedKey = normalizeStorageKey(key);

    if (!normalizedKey || normalizedKey.includes("..")) {
      throw new StorageError("INVALID_KEY", "Storage key is invalid", {
        statusCode: 400,
        details: { key },
      });
    }

    const resolvedPath = path.resolve(this.rootDirectory, normalizedKey);

    if (
      resolvedPath !== this.rootDirectory &&
      !resolvedPath.startsWith(this.rootDirectoryWithSep)
    ) {
      throw new StorageError("INVALID_KEY", "Storage key escapes root", {
        statusCode: 400,
        details: { key },
      });
    }

    return resolvedPath;
  }

  /**
   * Reads object metadata from the local filesystem.
   *
   * @param key Logical storage key.
   * @returns Object metadata mapped from file stats.
   */
  private async readMetadata(key: string): Promise<StorageObjectMetadata> {
    const absolutePath = this.resolveKeyPath(key);

    try {
      const fileInfo = await stat(absolutePath);

      return {
        key,
        contentType: "application/octet-stream",
        contentLength: fileInfo.size,
        etag: null,
        lastModified: fileInfo.mtime,
      };
    } catch (error) {
      throw new StorageError("NOT_FOUND", `Object not found: ${key}`, {
        statusCode: 404,
        cause: error,
      });
    }
  }

  private partsDirectory(uploadId: string): string {
    return this.resolveKeyPath(`_multipart/${uploadId}`);
  }

  async createMultipartUpload(): Promise<string> {
    const uploadId = randomUUID();

    await mkdir(this.partsDirectory(uploadId), { recursive: true });

    return uploadId;
  }

  async uploadPart(input: StoragePartInput): Promise<StoragePart> {
    const directory = this.partsDirectory(input.uploadId);

    await pipeline(input.stream, createWriteStream(path.join(directory, String(input.partNumber))));

    const { size } = await stat(path.join(directory, String(input.partNumber)));

    return { partNumber: input.partNumber, sizeBytes: size, etag: String(input.partNumber) };
  }

  async listParts(_key: string, uploadId: string): Promise<StoragePart[]> {
    const directory = this.partsDirectory(uploadId);
    const names = await readdir(directory);
    const parts = await Promise.all(
      names.map(async (name) => ({
        partNumber: Number(name),
        sizeBytes: (await stat(path.join(directory, name))).size,
        etag: name,
      })),
    );

    return parts.sort((a, b) => a.partNumber - b.partNumber);
  }

  async completeMultipartUpload(
    key: string,
    uploadId: string,
    parts: StoragePart[],
  ): Promise<void> {
    const directory = this.partsDirectory(uploadId);
    const target = this.resolveKeyPath(key);

    await mkdir(path.dirname(target), { recursive: true });

    const output = createWriteStream(target);

    for (const part of parts) {
      await pipeline(createReadStream(path.join(directory, String(part.partNumber))), output, {
        end: false,
      });
    }

    await new Promise<void>((resolve, reject) => {
      output.once("error", reject);
      output.end(resolve);
    });
    await rm(directory, { recursive: true, force: true });
  }

  async abortMultipartUpload(_key: string, uploadId: string): Promise<void> {
    await rm(this.partsDirectory(uploadId), { recursive: true, force: true });
  }

  async put(input: StoragePutInput): Promise<StorageObjectMetadata> {
    const absolutePath = this.resolveKeyPath(input.key);

    await mkdir(path.dirname(absolutePath), { recursive: true });

    try {
      await pipeline(input.stream, createWriteStream(absolutePath, { flags: "w" }));
      const fileInfo = await stat(absolutePath);

      return {
        key: input.key,
        contentType: input.contentType,
        contentLength: fileInfo.size,
        etag: null,
        lastModified: fileInfo.mtime,
      };
    } catch (error) {
      await rm(absolutePath, { force: true });

      if (error instanceof StorageError) {
        throw error;
      }

      throw new StorageError("UPLOAD_STREAM_FAILED", "Failed to store object", {
        statusCode: 500,
        details: { key: input.key },
      });
    }
  }

  async getStream(key: string): Promise<Readable> {
    const absolutePath = this.resolveKeyPath(key);

    try {
      await stat(absolutePath);
      return createReadStream(absolutePath);
    } catch (error) {
      throw new StorageError("NOT_FOUND", `Object not found: ${key}`, {
        statusCode: 404,
        cause: error,
      });
    }
  }

  async getRange(key: string, start: number, end: number): Promise<Readable> {
    const absolutePath = this.resolveKeyPath(key);

    try {
      await stat(absolutePath);
    } catch (error) {
      throw new StorageError("NOT_FOUND", `Object not found: ${key}`, {
        statusCode: 404,
        cause: error,
      });
    }
    return end <= start ? Readable.from([]) : createReadStream(absolutePath, { start, end: end - 1 });
  }

  async delete(key: string): Promise<void> {
    const absolutePath = this.resolveKeyPath(key);
    await rm(absolutePath, { force: true });
  }

  async exists(key: string): Promise<boolean> {
    const absolutePath = this.resolveKeyPath(key);

    try {
      await stat(absolutePath);
      return true;
    } catch {
      // Missing or unreadable both mean "not there" for the callers.
      return false;
    }
  }

  async createDownloadUrl(key: string, ttlSeconds: number): Promise<string> {
    const expiresAt = Date.now() + ttlSeconds * 1000;

    return `${this.downloadBaseUrl}/api/v1/media/files/${encodeURIComponent(key)}?expiresAt=${expiresAt}`;
  }

  async move(fromKey: string, toKey: string): Promise<void> {
    const sourcePath = this.resolveKeyPath(fromKey);
    const targetPath = this.resolveKeyPath(toKey);

    await mkdir(path.dirname(targetPath), { recursive: true });
    await rename(sourcePath, targetPath);
  }

  async listKeys(prefix: string = ""): Promise<string[]> {
    const keys: string[] = [];

    const walk = async (directory: string, relativePrefix: string): Promise<void> => {
      const entries = await readdir(directory, { withFileTypes: true });

      for (const entry of entries) {
        const absolutePath = path.join(directory, entry.name);
        const key = relativePrefix
          ? `${relativePrefix}/${entry.name}`
          : entry.name;

        if (entry.isDirectory()) {
          await walk(absolutePath, key);
          continue;
        }

        keys.push(key.replace(/\\/g, "/"));
      }
    };

    await mkdir(this.rootDirectory, { recursive: true });
    await walk(this.rootDirectory, "");

    if (!prefix) {
      return keys;
    }

    return keys.filter((key) => key.startsWith(prefix));
  }

  async *listObjects(prefix: string = ""): AsyncGenerator<StorageObjectEntry[]> {
    for (const key of await this.listKeys(prefix)) {
      const { contentLength, lastModified } = await this.readMetadata(key);

      yield [{ key, sizeBytes: contentLength ?? 0, lastModified }];
    }
  }

  async stat(key: string): Promise<StorageObjectMetadata> {
    return this.readMetadata(key);
  }
}
