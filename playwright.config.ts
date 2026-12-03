import { execFileSync } from "node:child_process";
import { defineConfig } from "@playwright/test";

// The built frontend (`npm run build:bundle --workspace @dnd/frontend`), served by the rules of
// nginx.conf (apps/frontend/scripts/serve-dist.ts). The smoke tests sign nobody in and the public
// pages never call the API, so no backend runs.
//
// The server takes the first free port of the project's E2E block (5370–5399, see "Local ports" in
// CLAUDE.md), so it never meets another project's server or a running dev server. Playwright loads
// this file again in every worker: the port is chosen once and handed down through the environment.
const E2E_PORTS = [5370, 5399] as const;

function freePort(): string {
  // A config file is loaded synchronously, and Node only probes ports asynchronously: a short child
  // process tries each port of the block and prints the first one it could bind.
  const probe = `
    const net = require("node:net");
    const [first, last] = process.argv.slice(1).map(Number);
    const tryPort = (port) => {
      if (port > last) { process.exitCode = 1; return; }
      const server = net.createServer();
      server.once("error", () => tryPort(port + 1));
      server.listen(port, "127.0.0.1", () => server.close(() => process.stdout.write(String(port))));
    };
    tryPort(first);
  `;
  return execFileSync(process.execPath, ["-e", probe, ...E2E_PORTS.map(String)], { encoding: "utf8" }).trim();
}

process.env.E2E_FRONTEND_PORT ||= freePort();
const port = process.env.E2E_FRONTEND_PORT;
const baseURL = process.env.E2E_BASE_URL ?? `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 30_000,
  forbidOnly: !!process.env.CI,
  webServer: {
    command: `node apps/frontend/scripts/serve-dist.ts ${port}`,
    url: baseURL,
    // Always its own server: the port was free a moment ago, so whatever answers there now is not ours.
    reuseExistingServer: false,
    timeout: 30_000,
  },
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { browserName: "chromium" },
    },
  ],
});
