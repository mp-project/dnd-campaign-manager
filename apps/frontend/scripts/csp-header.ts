/**
 * After `vite build`: writes the Content-Security-Policy (report only, see
 * `src/core/security/contentSecurityPolicy.ts`) as an nginx snippet to `dist-server/csp.conf`, from
 * the build settings (environment, else `.env` of the frontend). The image copies it next to
 * nginx.conf, which includes it in every location; the end-to-end server sends it as well. Outside
 * `dist`, so it isn't served as a file.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { loadEnv } from "vite";

import { cspNginxSnippet, sentryReportUri } from "../src/core/security/contentSecurityPolicy.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const out = fileURLToPath(new URL("../dist-server/", import.meta.url));
const env = loadEnv(process.env.NODE_ENV === "development" ? "development" : "production", root, "VITE_");

mkdirSync(out, { recursive: true });
writeFileSync(`${out}csp.conf`, cspNginxSnippet(env));
if (sentryReportUri(env)) {
  console.log("csp: report-only policy written, reports go to Sentry");
} else {
  console.warn("csp: report-only policy written without a report address (VITE_SENTRY_DSN not set)");
}
