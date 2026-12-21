const transform = {
  "^.+\\.ts$": [
    "@swc/jest",
    {
      sourceMaps: "inline",
      module: {
        type: "commonjs",
      },
      jsc: {
        target: "es2022",
        parser: {
          syntax: "typescript",
          decorators: true,
        },
        // TypeScript standard decorators (TC39), like tsc and tsx, not the legacy experimental ones.
        transform: {
          decoratorVersion: "2022-03",
        },
      },
    },
  ],
};

// Unit tests share no state (their script passes `--maxWorkers=50%`). Integration tests get one
// database (cloned by the global setup) and one Redis index per worker; Redis has the databases
// 1..15 for them (0 is refused), so they run on half the cores, at most 15 workers.
const os = require("node:os");

module.exports = {
  maxWorkers: Math.max(1, Math.min(15, Math.floor(os.availableParallelism() / 2))),
  projects: [
    {
      displayName: "unit",
      testEnvironment: "node",
      testMatch: ["<rootDir>/tests/unit/**/*.test.ts"],
      transform,
      moduleNameMapper: {
        "^(\\.{1,2}/.*)\\.js$": "$1",
        "^#core/(.*)$": "<rootDir>/src/core/$1",
        "^#src/(.*)$": "<rootDir>/src/$1",
        "^#test/(.*)$": "<rootDir>/tests/$1",
      },
      setupFiles: ["<rootDir>/tests/setup/env.ts"],
    },
    {
      displayName: "integration",
      testEnvironment: "node",
      testMatch: ["<rootDir>/tests/integration/**/*.test.ts"],
      transform,
      moduleNameMapper: {
        "^(\\.{1,2}/.*)\\.js$": "$1",
        "^#core/(.*)$": "<rootDir>/src/core/$1",
        "^#src/(.*)$": "<rootDir>/src/$1",
        "^#test/(.*)$": "<rootDir>/tests/$1",
      },
      // Migrates a template once and clones it per worker; each test only empties the tables.
      globalSetup: "<rootDir>/tests/setup/integrationGlobal.ts",
      setupFiles: ["<rootDir>/tests/setup/env.ts"],
      setupFilesAfterEnv: ["<rootDir>/tests/setup/integration.ts"],
    },
  ],
};
