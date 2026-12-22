/**
 * Serves the built frontend (`dist`) the way nginx does in production (`nginx.conf`), for the
 * end-to-end tests: files as they are, a prerendered page by its address (`/en` → `en/index.html`),
 * the app's areas get `app.html` with 200, every other address `404.html` with 404, and a trailing
 * slash redirects. The app's areas are read from `nginx.conf` itself, so both always agree, and
 * pages carry the Content-Security-Policy the build wrote for nginx (`dist-server/csp.conf`).
 *
 * `node scripts/serve-dist.ts [port]` (default 5370, the first port of the E2E block). Not for production: no compression, no caching.
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const dist = fileURLToPath(new URL("../dist/", import.meta.url));
const nginx = readFileSync(fileURLToPath(new URL("../nginx.conf", import.meta.url)), "utf8");
const appArea = new RegExp(/"~(\^\/\([^"]+)"\s+1;/.exec(nginx)?.[1] ?? "(?!)");
const port = Number(process.argv[2] ?? 5370);
/** The headers of the build's nginx snippet (`add_header <name> "<value>" always;`). */
const cspFile = fileURLToPath(new URL("../dist-server/csp.conf", import.meta.url));
const pageHeaders = existsSync(cspFile)
  ? Object.fromEntries(
      [...readFileSync(cspFile, "utf8").matchAll(/^add_header (\S+) "((?:[^"\\]|\\.)*)"/gm)].map(([, name, value]) => [
        name!,
        value!.replace(/\\"/g, '"'),
      ]),
    )
  : {};

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".pdf": "application/pdf",
  ".txt": "text/plain",
  ".xml": "application/xml",
};

/** The file for an address, if dist has one (`/faq` → `faq/index.html`). */
function fileFor(path: string): string | null {
  const file = normalize(join(dist, path));
  if (!file.startsWith(dist)) return null;
  for (const candidate of [file, join(file, "index.html")]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return null;
}

const server = createServer((request, response) => {
  const path = decodeURIComponent(new URL(request.url ?? "/", "http://localhost").pathname);
  if (path.length > 1 && path.endsWith("/")) {
    response.writeHead(301, { location: path.replace(/\/+$/, "") });
    response.end();
    return;
  }
  const file = fileFor(path);
  const [status, served] = file ? [200, file] : appArea.test(path) ? [200, join(dist, "app.html")] : [404, join(dist, "404.html")];
  const type = TYPES[extname(served)] ?? "application/octet-stream";
  response.writeHead(status, { "content-type": type, ...(type.startsWith("text/html") ? pageHeaders : {}) });
  response.end(readFileSync(served));
});

server.listen(port, "127.0.0.1", () => {
  process.stdout.write(`serve-dist: http://127.0.0.1:${port}\n`);
});
