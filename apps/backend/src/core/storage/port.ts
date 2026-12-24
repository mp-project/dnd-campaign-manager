import type { Readable } from "node:stream";

export type StoragePutInput = {
  key: string;
  stream: Readable;
  contentType: string;
  contentLength?: number;
  metadata?: Record<string, string>;
};

export type StorageObjectMetadata = {
  key: string;
  contentType: string;
  contentLength: number | null;
  etag: string | null;
  lastModified: Date | null;
};

/** An object as a listing names it. */
export type StorageObjectEntry = { key: string; sizeBytes: number; lastModified: Date | null };

export type StorageDownloadOptions = {
  contentType?: string;
  contentDisposition?: string;
  cacheControl?: string;
};

export type StoragePartInput = {
  key: string;
  uploadId: string;
  partNumber: number;
  stream: Readable;
  contentLength: number;
};

export type StoragePart = {
  partNumber: number;
  sizeBytes: number;
  etag: string;
};

/** `unavailable`: S3 settings are missing; every operation answers 503 (`UnavailableStorage`). */
export type StorageDriver = "s3" | "local" | "memory" | "unavailable";

export type StoragePort = {
  readonly driver: StorageDriver;
  /** Whether a browser can fetch `createDownloadUrl` itself; otherwise content goes through the API. */
  readonly supportsDirectDownload: boolean;
  /** Parts may arrive in any order and be sent again; the object only appears on completion. */
  createMultipartUpload(key: string, contentType: string): Promise<string>;
  uploadPart(input: StoragePartInput): Promise<StoragePart>;
  listParts(key: string, uploadId: string): Promise<StoragePart[]>;
  completeMultipartUpload(key: string, uploadId: string, parts: StoragePart[]): Promise<void>;
  /** Also succeeds when the upload no longer exists. */
  abortMultipartUpload(key: string, uploadId: string): Promise<void>;
  put(input: StoragePutInput): Promise<StorageObjectMetadata>;
  getStream(key: string): Promise<Readable>;
  /** The bytes from `start` up to (not including) `end`, so a large file is read in pieces. */
  getRange(key: string, start: number, end: number): Promise<Readable>;
  delete(key: string): Promise<void>;
  exists(key: string): Promise<boolean>;
  /** The URL stays valid for at least `ttlSeconds`. */
  createDownloadUrl(
    key: string,
    ttlSeconds: number,
    options?: StorageDownloadOptions,
  ): Promise<string>;
  move?(fromKey: string, toKey: string): Promise<void>;
  listKeys?(prefix?: string): Promise<string[]>;
  /** Every object with its size, in batches, so a large storage is never held at once. */
  listObjects?(prefix?: string): AsyncIterable<StorageObjectEntry[]>;
  stat(key: string): Promise<StorageObjectMetadata>;
};
