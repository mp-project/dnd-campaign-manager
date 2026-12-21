/**
 * Lays out the built backend (`dist`) as the npm package `@mp-project/questaria-kernel`, which the
 * private admin website installs as `@dnd/backend` (`docs/admin-website.md`). Only `./kernel` and
 * `./tables` are exported; `#core/*` and `#src/*` point into `dist`, so the package needs no sources.
 *
 * `npm run kernel:pack -- --version <semver> --release <commit> --out <folder>` (after
 * `npm run build`); the deploy workflow publishes the folder to GitHub Packages.
 */
import { cp, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";

import pino from "pino";

import { createLogger } from "#core/log/logger";
import { runScript } from "#core/log/processErrors";

const PACKAGE_NAME = "@mp-project/questaria-kernel";
const backendRoot = resolve(import.meta.dirname, "..");
const logger = createLogger(
  { level: "info", pretty: false },
  pino.destination(2),
);

async function packKernel(): Promise<void> {
  const { values } = parseArgs({
    options: {
      version: { type: "string" },
      release: { type: "string" },
      out: { type: "string" },
    },
  });

  if (!values.version || !/^\d+\.\d+\.\d+$/.test(values.version))
    throw new Error("--version <major.minor.patch> is required");
  if (!values.release || !/^[0-9a-f]{7,40}$/.test(values.release))
    throw new Error("--release <commit> is required");
  if (!values.out) throw new Error("--out <folder> is required");

  const dist = join(backendRoot, "dist");
  await stat(join(dist, "kernel.js")).catch(() => {
    throw new Error(
      "dist/kernel.js is missing: run `npm run build --workspace @dnd/backend` first",
    );
  });

  const backend = JSON.parse(
    await readFile(join(backendRoot, "package.json"), "utf8"),
  ) as {
    exports: Record<string, unknown>;
    dependencies: Record<string, string>;
  };
  const root = JSON.parse(
    await readFile(join(backendRoot, "../../package.json"), "utf8"),
  ) as { engines?: Record<string, string> };

  const out = resolve(values.out);
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  await cp(dist, join(out, "dist"), { recursive: true });

  const manifest = {
    name: PACKAGE_NAME,
    version: values.version,
    description:
      "Domain kernel of Questaria for the admin website (built backend, no HTTP routes).",
    license: "UNLICENSED",
    type: "module",
    repository: {
      type: "git",
      url: "git+https://github.com/mp-project/dnd-campaign-manager.git",
      directory: "apps/backend",
    },
    gitHead: values.release,
    engines: root.engines,
    exports: backend.exports,
    imports: {
      "#core/*": "./dist/core/*.js",
      "#src/*": "./dist/*.js",
    },
    files: ["dist"],
    dependencies: backend.dependencies,
    publishConfig: { registry: "https://npm.pkg.github.com" },
  };
  await writeFile(
    join(out, "package.json"),
    `${JSON.stringify(manifest, null, 2)}\n`,
  );
  await writeFile(
    join(out, "README.md"),
    `# ${PACKAGE_NAME}\n\nDomain kernel of Questaria (release ${values.release}), built from \`apps/backend\`. ` +
      "Used by the admin website as `@dnd/backend`; see `docs/admin-website.md` in the app repository.\n",
  );

  logger.info(
    {
      package: PACKAGE_NAME,
      version: values.version,
      release: values.release,
      out,
    },
    "Kernel package laid out",
  );
}

void runScript(logger, "kernel-pack", packKernel);
