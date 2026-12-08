import { defineConfig, mergeConfig } from "vitest/config";

import viteConfig from "./vite.config";

export default defineConfig((env) =>
  mergeConfig(viteConfig(env), {
    test: {
      environment: "jsdom",
      // Threads start faster than forks; setup.ts checks that the storage is still jsdom's.
      pool: "threads",
      include: ["tests/unit/**/*.test.ts", "src/**/*.test.ts"],
      css: false,
      setupFiles: ["tests/unit/setup.ts"],
      // Node's own Web Storage (on by default since Node 25) would shadow jsdom's localStorage and
      // sessionStorage with an empty, unusable one.
      execArgv: ["--no-experimental-webstorage"],
      // Absolute, whatever the local .env says: Node's Request (jsdom has none) can't take the
      // relative "/api/v1" the browser resolves against the page.
      env: { VITE_API_BASE_URL: "http://app.localhost/api/v1" },
    },
  }),
);
