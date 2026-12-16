/**
 * The admin website for `npm run dev`: its backend (http://localhost:5306) and frontend
 * (http://admin.localhost:5305). It is a private repo of its own, checked out as `admin/`
 * (gitignored); without it, or without its dependencies, this says so and waits instead of exiting,
 * since the dev runner (`scripts/dev.mjs`) would otherwise stop everything else too.
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const admin = fileURLToPath(new URL("../admin/", import.meta.url));

function idle(reason) {
  console.log(`[admin] not started: ${reason}`);
  setInterval(() => {}, 1 << 30);
}

if (!existsSync(`${admin}package.json`)) {
  idle("no admin/ in this checkout");
} else if (!existsSync(`${admin}node_modules`)) {
  idle("admin dependencies missing, run `npm install` in admin/ once");
} else {
  const child = spawn("npm", ["run", "-s", "dev"], { cwd: admin, stdio: "inherit", shell: process.platform === "win32" });
  for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
  child.on("exit", (code) => process.exit(code ?? 0));
}
