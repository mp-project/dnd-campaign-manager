import type { Readable } from "node:stream";

/** What a scan found: nothing, a known signature, or too much data to look at completely. */
export type ScanResult =
  | { verdict: "CLEAN" }
  | { verdict: "INFECTED"; signature: string }
  | { verdict: "TOO_LARGE" };

/**
 * Looks into uploaded files for malware. Optional: without a scanner (`CLAMAV_HOST` unset) files
 * are released unscanned. A scanner that can't be reached throws `ScannerUnavailableError`, so the
 * caller tries again later instead of deciding anything.
 */
export type MalwareScanner = {
  scan(content: Readable): Promise<ScanResult>;
};

/**
 * Reported to Sentry when a file is released without a complete scan; grouped by reason (the
 * message names nothing else), so each reason is one issue to alert on.
 */
export class UnscannedFileReleasedError extends Error {
  constructor(readonly reason: "SCANNER_UNAVAILABLE" | "TOO_LARGE") {
    super(`File released without a virus scan (${reason})`);
    this.name = "UnscannedFileReleasedError";
  }
}

export class ScannerUnavailableError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "ScannerUnavailableError";
  }
}
