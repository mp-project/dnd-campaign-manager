import { withOnlyKind } from "#src/modules/import-export/imports/contentClosure";

describe("withOnlyKind", () => {
  const files = new Map<string, Record<string, unknown>[]>(
    Object.entries({
        classes: [{ id: "c1", assetId: "class", levels: [{ features: ["feature"] }] }],
        subclasses: [{ id: "s1", assetId: "subclass", classId: "c1" }],
        features: [{ assetId: "feature", grants: { spell: "spell" } }, { assetId: "other-feature" }],
        spells: [{ assetId: "spell" }, { assetId: "other-spell", listedFor: "class" }],
        items: [{ assetId: "item" }],
    }),
  );
  const idsOf = (kind: string) =>
    Object.fromEntries([...withOnlyKind(files, kind)].map(([file, records]) => [file, records.map((record) => record.assetId)]));

  it("keeps a kind with what belongs to it and what its entries name, further on too", () => {
    expect(idsOf("classes")).toEqual({ classes: ["class"], subclasses: ["subclass"], features: ["feature"], spells: ["spell"], items: [] });
  });

  it("keeps nothing that only names an entry of the kind", () => {
    expect(idsOf("items")).toEqual({ classes: [], subclasses: [], features: [], spells: [], items: ["item"] });
  });
});
