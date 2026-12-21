import { describe, expect, it } from "vitest";

import guideData from "@/core/api/generated/importGuide.json";
import { formatPackageEntries } from "@/modules/import-export/formatPackage";
import type { ImportGuide } from "@/modules/import-export/guide";
import de from "@/modules/import-export/locales/de.json";
import en from "@/modules/import-export/locales/en.json";
import { zipFiles } from "@/modules/import-export/zip";

const guide = guideData as unknown as ImportGuide;
const t = (key: string) => key;
const paths = (scope: string) => formatPackageEntries({ guide, scope, kindName: (name) => name, edition: 2024, t }).map((entry) => entry.path);

/** The stored files of an archive, read through its central directory. */
async function readZip(blob: Blob): Promise<Map<string, string>> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const view = new DataView(bytes.buffer);
  const end = bytes.length - 22;
  const count = view.getUint16(end + 10, true);
  const decoder = new TextDecoder();
  const files = new Map<string, string>();
  let at = view.getUint32(end + 16, true);

  expect(view.getUint32(end, true)).toBe(0x06054b50);
  for (let index = 0; index < count; index++) {
    expect(view.getUint32(at, true)).toBe(0x02014b50);
    const size = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const offset = view.getUint32(at + 42, true);
    const name = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength));
    const dataStart = offset + 30 + view.getUint16(offset + 26, true);

    files.set(name, decoder.decode(bytes.subarray(dataStart, dataStart + size)));
    at += 46 + nameLength;
  }
  return files;
}

describe("import format package", () => {
  it("holds for one kind the guide, its schema and its example, nothing of other kinds", () => {
    expect(paths("npcs")).toEqual([
      "README.md",
      "schema/media-files.schema.json",
      "examples/example-with-picture.zip",
      "schema/npcs.schema.json",
      "examples/npcs.json",
    ]);
  });

  it.each(["content", "campaign"])("describes and shows every data file of a whole campaign (%s)", async (scope) => {
    const entries = formatPackageEntries({ guide, scope, kindName: (name) => name, edition: 2024, t });
    const readme = entries.find((entry) => entry.path === "README.md");
    const example = entries.find((entry) => entry.path === "examples/example-campaign.zip");
    const files = await readZip(new Blob([example && "bytes" in example ? example.bytes : ""] as BlobPart[]));

    expect(guide.campaign.order).toEqual(expect.arrayContaining(["storylines", "storyline-sections", "storyline-section-positions", "flags"]));
    for (const file of guide.campaign.order) {
      expect(paths(scope)).toEqual(expect.arrayContaining([`schema/${file}.schema.json`, `campaign/data/${file}.json`]));
      expect(JSON.parse(files.get(`data/${file}.json`) ?? "[]")).not.toEqual([]);
      expect(readme && "text" in readme ? readme.text : "").toContain(`**\`data/${file}.json\`**`);
    }
    for (const record of JSON.parse(files.get("data/media-files.json") ?? "[]") as { file: string }[]) expect(files.has(record.file)).toBe(true);
  });

  it("has a text for every file only a campaign brings, in both languages", () => {
    const names = guide.campaign.files.map((file) => file.contentType).sort();

    expect(Object.keys(de.formatInfo.campaignFiles).sort()).toEqual(names);
    expect(Object.keys(en.formatInfo.campaignFiles).sort()).toEqual(names);
  });

  it("writes an archive whose files read back as written, names and texts in UTF-8", async () => {
    const files = await readZip(zipFiles([
      { path: "README.md", text: "Größe ✓" },
      { path: "schema/a.json", text: "{}\n" },
    ]));

    expect(files.get("README.md")).toBe("Größe ✓");
    expect(files.get("schema/a.json")).toBe("{}\n");
  });

  it("explains pictures and packs a ready ZIP file whose entry names the picture it holds", async () => {
    const entries = formatPackageEntries({ guide, scope: "npcs", kindName: (name) => name, edition: null, t });
    const readme = entries.find((entry) => entry.path === "README.md");
    const example = entries.find((entry) => entry.path === "examples/example-with-picture.zip");
    const files = await readZip(new Blob([example && "bytes" in example ? example.bytes : ""] as BlobPart[]));
    const [file] = JSON.parse(files.get("data/media-files.json") ?? "[]") as { id: string; file: string }[];
    const [record] = JSON.parse(files.get("data/npcs.json") ?? "[]") as { media: { mediaId: string }[] }[];

    expect(readme && "text" in readme ? readme.text : "").toContain('"mediaId": "bild-1"');
    expect(JSON.parse(files.get("manifest.json") ?? "{}")).toEqual({ format: guide.format, formatVersion: guide.formatVersion });
    expect(files.get(file?.file ?? "")).toContain("PNG");
    expect(record?.media[0]?.mediaId).toBe(file?.id);
  });

  it("packs the example of a kind as an importable file", async () => {
    const entries = formatPackageEntries({ guide, scope: "locations", kindName: (name) => name, edition: null, t });
    const files = await readZip(zipFiles(entries));
    const example = JSON.parse(files.get("examples/locations.json") ?? "{}") as { format: string; files: Record<string, unknown[]> };

    expect(example.format).toBe(guide.format);
    expect(example.files.locations?.length).toBeGreaterThan(0);
  });
});
