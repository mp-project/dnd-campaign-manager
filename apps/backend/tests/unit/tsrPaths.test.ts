import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/** tsr can't read package.json, so tsconfig.tsr.json repeats the subpath imports as paths. */
describe("tsconfig.tsr.json", () => {
  it("maps every subpath import to the files the development condition loads", () => {
    const imports = (
      JSON.parse(readFileSync(resolve(process.cwd(), "package.json"), "utf8")) as {
        imports: Record<string, { development: string }>;
      }
    ).imports;
    // Comments are allowed in tsconfig files; this one has only `//` lines.
    const tsconfig = JSON.parse(
      readFileSync(resolve(process.cwd(), "tsconfig.tsr.json"), "utf8").replace(/^\s*\/\/.*$/gm, ""),
    ) as { compilerOptions: { paths: Record<string, string[]> } };

    const expected = Object.fromEntries(
      Object.entries(imports).map(([key, target]) => [key, [target.development.replace(/\.ts$/, "")]]),
    );

    expect(tsconfig.compilerOptions.paths).toEqual(expected);
  });
});
