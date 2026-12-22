import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";

import { fieldNamesOf, SHEETS } from "@/modules/guides/templates/sheets";
import { readTemplate } from "@/modules/guides/templates/readTemplate";
import { npcFormFromTemplate } from "@/modules/npcs/npcTemplate";

const headings = { wants: "Will:", offers: "Bekommt:", otherwise: "Sonst:", connections: "Verbindungen:", notes: "Notizen:" };
const context = {
  places: [{ assetId: "harbour", name: "Nebelhafen" }, { assetId: "a", name: "Turm" }, { assetId: "b", name: "Turm" }],
  species: [{ assetId: "elf", name: "Elf" }],
  headings,
};
const from = (values: Record<string, string>) => npcFormFromTemplate(new Map(Object.entries(values)), context);

/** A PDF with text fields as one of our sheets has them. */
async function pdf(names: readonly string[], values: Record<string, string> = {}, keywords?: string[]): Promise<Blob> {
  const document = await PDFDocument.create();
  const page = document.addPage();
  for (const name of names) {
    const field = document.getForm().createTextField(name);
    field.addToPage(page);
    if (values[name]) field.setText(values[name]);
  }
  if (keywords) document.setKeywords(keywords);
  const bytes = await document.save();
  return { size: bytes.length, arrayBuffer: async () => bytes.slice().buffer } as unknown as Blob;
}

describe("NPC sheet as a person", () => {
  it("fills the fields the app has", () => {
    const { form, open } = from({
      "person.name": "Mira",
      "person.role": "Hafenmeisterin",
      "person.species": "elf",
      "person.place": "nebelhafen",
      "person.attitude": "Misstrauisch",
      "core.hides": "Schmuggelt",
      "portrayal.voice": "Leise",
      "portrayal.line": "Nicht hier.",
    });
    expect(form).toMatchObject({
      name: "Mira",
      roleLabel: "Hafenmeisterin",
      speciesSource: "COMPENDIUM",
      speciesAssetId: "elf",
      locationAssetId: "harbour",
      attitude: "SUSPICIOUS",
      secret: "Schmuggelt",
      voice: "Leise\n\nNicht hier.",
      gmNotes: "",
    });
    expect(open).toEqual([]);
  });

  it("asks for what fits nothing for sure and keeps an unknown species as text", () => {
    const { form, open } = from({ "person.species": "Halbriese", "person.place": "Turm", "person.attitude": "nicht freundlich" });
    expect(form).toMatchObject({ speciesSource: "TEXT", speciesText: "Halbriese" });
    expect(form.locationAssetId).toBeUndefined();
    expect(form.attitude).toBeUndefined();
    expect(open).toEqual([{ field: "place", text: "Turm" }, { field: "attitude", text: "nicht freundlich" }]);
  });

  it("keeps the rest in the game master's notes under headings", () => {
    const { form } = from({ "core.wants": "Ruhe", "connections.1.name": "Rovan", "connections.1.relationship": "Bruder", "connections.3.name": "Die Gilde", "play.notes": "Trinkt Tee" });
    expect(form.gmNotes).toBe("Will:\nRuhe\n\nVerbindungen:\n- Rovan: Bruder\n- Die Gilde\n\nNotizen:\nTrinkt Tee");
  });
});

describe("reading a template PDF", () => {
  const names = fieldNamesOf(SHEETS.npc).filter((name) => name !== "person.portrait");

  it("reads the written fields of a marked sheet", async () => {
    const { id, values } = await readTemplate(await pdf(names, { "person.name": " Mira ", "core.wants": "Eins\nZwei" }, ["questaria-template:npc", "version:1"]));
    expect(id).toBe("npc");
    expect([...values]).toEqual([["person.name", "Mira"], ["core.wants", "Eins\nZwei"]]);
  });

  it("knows a sheet that lost its keywords by its fields", async () => {
    const all = fieldNamesOf(SHEETS.npc);
    expect((await readTemplate(await pdf(all, { "person.name": "Mira" }))).id).toBe("npc");
  });

  it.each([
    ["foreign", () => pdf(["CharacterName"], { CharacterName: "Mira" })],
    ["noFields", () => pdf([])],
    ["empty", () => pdf(names, {}, ["questaria-template:npc", "version:1"])],
    ["newer", () => pdf(names, { "person.name": "Mira" }, ["questaria-template:npc", "version:99"])],
    ["unreadable", async () => ({ size: 3, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer }) as unknown as Blob],
  ])("refuses a file: %s", async (problem, file) => {
    await expect(readTemplate(await file())).rejects.toMatchObject({ problem });
  });
});
