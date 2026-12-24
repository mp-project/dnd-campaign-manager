import { randomBytes } from "node:crypto";
import { Readable } from "node:stream";
import { buffer } from "node:stream/consumers";

import { ZipFile } from "yazl";

import { InMemoryStorage } from "#core/storage/inMemoryStorage";
import { openImportArchive } from "#src/modules/import-export/imports/ImportArchive";

async function zipOf(entries: Record<string, Buffer>): Promise<Buffer> {
  const zip = new ZipFile();

  for (const [name, content] of Object.entries(entries)) zip.addBuffer(content, name, { compress: !name.startsWith("media/") });
  zip.end();
  return buffer(zip.outputStream);
}

describe("an import ZIP read from the storage in ranges", () => {
  it("reads the data and every media file without fetching the whole object", async () => {
    const storage = new InMemoryStorage();
    const large = randomBytes(3 * 1024 * 1024);
    const small = Array.from({ length: 40 }, (_, index) => [`media/${index}/small.bin`, randomBytes(2000)] as const);
    const file = await zipOf({
      "manifest.json": Buffer.from(JSON.stringify({ format: "questaria.campaign-export", formatVersion: 1, campaign: { name: "Test" } })),
      "data/spells.json": Buffer.from(JSON.stringify([{ id: "spell-light", asset: { title: "Light" } }])),
      "media/large/picture.bin": large,
      ...Object.fromEntries(small),
    });

    await storage.put({ key: "imports/test.zip", stream: Readable.from(file), contentType: "application/zip" });
    const ranges: [number, number][] = [];
    const getRange = storage.getRange.bind(storage);

    storage.getRange = (key, start, end) => {
      ranges.push([start, end]);
      return getRange(key, start, end);
    };
    const archive = await openImportArchive(storage, "imports/test.zip", "application/zip", (name) => name === "spells");

    try {
      expect(archive.campaign?.name).toBe("Test");
      expect(archive.files.get("spells")).toHaveLength(1);
      expect(archive.mediaPaths()).toHaveLength(41);
      await expect(buffer(await (archive.media("media/large/picture.bin")?.open() as Promise<Readable>))).resolves.toEqual(large);
      for (const [path, content] of small) await expect(buffer(await (archive.media(path)?.open() as Promise<Readable>))).resolves.toEqual(content);
    } finally {
      await archive.close();
    }
    expect(ranges.every(([start, end]) => end - start < file.length)).toBe(true);
    expect(ranges.length).toBeLessThan(20);
  });

  it("calls a file that is no ZIP a format failure", async () => {
    const storage = new InMemoryStorage();

    await storage.put({ key: "imports/broken.zip", stream: Readable.from(Buffer.from("not a zip at all")), contentType: "application/zip" });
    await expect(openImportArchive(storage, "imports/broken.zip", "application/zip", () => true)).rejects.toMatchObject({ failure: "format" });
  });
});
