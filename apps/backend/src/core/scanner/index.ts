import type { AppEnv } from "#core/env";
import { ClamAvScanner } from "#core/scanner/clamav";
import type { MalwareScanner } from "#core/scanner/port";

export { ClamAvScanner, parseReply } from "#core/scanner/clamav";
export {
  type MalwareScanner,
  type ScanResult,
  ScannerUnavailableError,
  UnscannedFileReleasedError,
} from "#core/scanner/port";

/** The scanner of the settings, or null when none is configured (files then pass unscanned). */
export function createMalwareScannerFromEnv(env: Pick<AppEnv, "CLAMAV_HOST" | "CLAMAV_PORT">): MalwareScanner | null {
  return env.CLAMAV_HOST ? new ClamAvScanner({ host: env.CLAMAV_HOST, port: env.CLAMAV_PORT }) : null;
}
