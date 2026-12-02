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

// Worker counts come from the scripts: unit tests share no state and run in parallel
// (`--maxWorkers=50%`), integration tests share one database and run in band.
module.exports = {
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
      // Builds the schema once per run; each test only empties the tables.
      globalSetup: "<rootDir>/tests/setup/integrationGlobal.ts",
      setupFiles: ["<rootDir>/tests/setup/env.ts"],
      setupFilesAfterEnv: ["<rootDir>/tests/setup/integration.ts"],
    },
  ],
};
