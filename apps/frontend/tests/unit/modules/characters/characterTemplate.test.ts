import { QueryClient } from "@tanstack/vue-query";
import { PDFDocument } from "pdf-lib";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { CharacterCasting } from "@/modules/characters/api";
import { blankBuild, newClass } from "@/modules/characters/build";
import { carriedBody, type CarriedSheet, stillLostSpells, stillOpen } from "@/modules/characters/carriedSheet";
import { nameForms, numberIn, onlyNamed, writtenCharacter } from "@/modules/characters/characterTemplate";
import { characterFromTemplate, itemsFor, scoresWithout } from "@/modules/characters/characterTemplateImport";
import { readTemplate } from "@/modules/guides/templates/readTemplate";

const api = vi.hoisted(() => ({ preview: vi.fn(), species: vi.fn(), classes: vi.fn(), backgrounds: vi.fn(), items: vi.fn(), spells: vi.fn() }));
vi.mock("@/modules/characters/api", async (original) => ({ ...(await original<object>()), previewCharacter: api.preview }));
vi.mock("@/modules/species/api", async (original) => ({ ...(await original<object>()), listSpeciesCatalog: api.species }));
vi.mock("@/modules/classes/api", async (original) => ({ ...(await original<object>()), listClassCatalog: api.classes }));
vi.mock("@/modules/backgrounds/api", async (original) => ({ ...(await original<object>()), listBackgroundCatalog: api.backgrounds }));
vi.mock("@/modules/items/api", async (original) => ({ ...(await original<object>()), listItemCatalog: api.items }));
vi.mock("@/modules/spells/api", async (original) => ({ ...(await original<object>()), listSpellCatalog: api.spells }));

const read = (values: Record<string, string>) => writtenCharacter(new Map(Object.entries(values)));

describe("what a character sheet says", () => {
  it("reads classes with levels however they are written", () => {
    const classes = (text: string, level = "") => read({ "basics.class": text, "basics.level": level }).classes.map((row) => `${row.name} ${row.level}`);

    expect(classes("Kämpfer", "5")).toEqual(["Kämpfer 5"]);
    expect(classes("Kämpfer Stufe 3")).toEqual(["Kämpfer 3"]);
    expect(classes("Schurke/in", "Stufe 2")).toEqual(["Schurke 2"]);
    expect(classes("Kämpfer (Champion) 3 / Magier 2", "5")).toEqual(["Kämpfer 3", "Magier 2"]);
    expect(classes("Kämpfer 3 und Magier", "5")).toEqual(["Kämpfer 3", "Magier 2"]);
    expect(classes("Fighter 15, Wizard 10")).toEqual(["Fighter 15", "Wizard 5"]);
    expect(read({ "basics.class": "Kämpfer (Champion)", "basics.subclass": "" }).subclasses).toEqual(["Champion"]);
  });

  it("reads numbers with separators and units", () => {
    expect(["2.700 EP", "2,700", "31", "ca. 12 TP", "keine"].map(numberIn)).toEqual([2700, 2700, 31, 12, null]);
  });

  it("knows alignments in both languages and keeps one it doesn't", () => {
    expect(read({ "basics.alignment": "Chaotisch Gut" }).alignment?.value).toBe("CHAOTIC_GOOD");
    expect(read({ "basics.alignment": "true neutral" }).alignment?.value).toBe("NEUTRAL");
    expect(read({ "basics.alignment": "launisch" }).alignment).toEqual({ value: null, text: "launisch" });
  });

  it("collects ticked skills, coins, spells and items with their page", () => {
    const written = read({
      "skills.stealth.expertise": "x",
      "skills.arcana.proficient": "x",
      "coins.gold": "1.250",
      "spells.1.2.name": "Schild",
      "spells.1.2.prepared": "x",
      "spells.0.1.name": "Licht",
      "inventory.10.name": "Fackel x5",
      "inventory.2.name": "Seil",
      "equipment.1.name": "Ring",
      "equipment.1.attuned": "x",
      "quickAccess.1.name": "Heiltrank",
      "quickAccess.1.count": "2",
    });

    expect(written.skills).toEqual(["arcana", "stealth"]);
    expect(written.expertise).toEqual(["stealth"]);
    expect(written.coins).toEqual({ GP: 1250 });
    expect(written.spells).toEqual([{ name: "Licht", level: 0, prepared: false }, { name: "Schild", level: 1, prepared: true }]);
    expect(written.items.map((item) => [item.name, item.quantity, item.place, item.worn, item.attuned])).toEqual([
      ["Ring", 1, null, true, true],
      ["Heiltrank", 2, "", false, false],
      ["Seil", 1, null, false, false],
      ["Fackel x5", 1, null, false, false],
    ]);
    expect(written.items[3]!.counted).toEqual({ name: "Fackel", quantity: 5 });
  });
});

describe("names", () => {
  const entries = [{ name: "Schurke" }, { name: "Kämpfer" }, { name: "Paladin" }, { name: "Elf" }, { name: "Turm" }, { name: "Turm" }];

  it("match folded, without brackets and in the feminine form, only when one fits", () => {
    expect(["schurkin", "Kämpferin", "Paladin", "Elfe", "Elf (Waldelf)", "Turm", "Barde"].map((name) => onlyNamed(entries, name)?.name ?? null)).toEqual([
      "Schurke", "Kämpfer", "Paladin", "Elf", "Elf", null, null,
    ]);
    expect(nameForms("")).toEqual([]);
    const crossbows = [{ name: "Armbrust (leicht)" }, { name: "Armbrust (schwer)" }];
    expect(["Leichte Armbrust", "Armbrust", "schwere armbrust"].map((name) => onlyNamed(crossbows, name)?.name ?? null)).toEqual(["Armbrust (leicht)", null, "Armbrust (schwer)"]);
  });
});

describe("items", () => {
  const offered = [
    { assetId: "torch", name: "Fackel", category: "ADVENTURING_GEAR", isStackable: true },
    { assetId: "mail", name: "Kettenhemd", category: "ARMOR", isStackable: false },
    { assetId: "dagger", name: "Dolch", category: "WEAPON", isStackable: false },
  ] as Parameters<typeof itemsFor>[1];
  const item = (name: string, more = {}) => ({ name, quantity: 1, counted: null, place: null, note: null, worn: false, attuned: false, ...more });

  it("adds up stacks, wears armor and keeps lines for the rest", () => {
    const { items, lost } = itemsFor(
      [
        item("Kettenhemd", { worn: true }),
        item("Fackel", { quantity: 3 }),
        item("Fackel x5", { counted: { name: "Fackel", quantity: 5 } }),
        item("Dolch", { place: "" }),
        item("Dolch", { quantity: 500 }),
        item("Glücksmünze", { quantity: 2, place: "Tasche", note: "von Mira" }),
      ],
      offered,
      "Griffbereit",
    );

    expect(items).toEqual([
      { itemAssetId: "mail", quantity: 1, quickAccess: null, equipped: true, attuned: false },
      { itemAssetId: "torch", quantity: 8, quickAccess: null, equipped: false, attuned: false },
      { itemAssetId: "dagger", quantity: 1, quickAccess: "Griffbereit", equipped: false, attuned: false },
    ]);
    expect(lost).toEqual(["Dolch × 500", "Glücksmünze × 2 (Tasche): von Mira"]);
  });

  it("counts pieces by the bundle where the compendium has only bundles", () => {
    const bolts = [{ assetId: "bolts", name: "Armbrustbolzen (20)", category: "AMMUNITION", isStackable: true }] as unknown as Parameters<typeof itemsFor>[1];
    const quantities = (quantity: number) => itemsFor([item("Armbrustbolzen", { quantity })], bolts, "").items.map((entry) => entry.quantity);

    expect([quantities(40), quantities(1), quantities(7)]).toEqual([[2], [1], []]);
  });
});

const casting = (mode: string, more = {}) =>
  ({ classKey: "class_1", preparationMode: mode, spellListId: "list", maxSpellLevel: 1, cantripsKnown: 1, spellsKnown: null, preparedSpells: 1, ...more }) as unknown as CharacterCasting;

describe("the sheet matched with the compendium", () => {
  const page = (rows: { name: string; [key: string]: unknown }[]) => ({ data: rows.map((row) => ({ assetId: row.name.toLowerCase(), selectable: true, ...row })), pageInfo: { nextCursor: null } });
  const context = {
    languageName: (code: string) => ({ elvish: "Elfisch", common: "Gemeinsprache" })[code] ?? code,
    skillName: (code: string) => code,
    currencyName: (code: string) => code,
    atHand: "Griffbereit",
    mayCarryItems: true,
    mayChangeState: true,
  };
  const option = (value: string, label: string | null = null) => ({ value, label, assetId: null });
  const choice = (path: (string | number)[], more: object) => ({ id: path.join("."), path, featureChoice: null, choiceType: null, label: null, minimum: 1, maximum: 1, assetTypes: [], featCategories: [], resets: [], allocation: null, options: [], ...more });

  /** Elves have a wood variant and +2 dexterity, wizards choose two skills and keep a spellbook. */
  function preview(_: string, build: ReturnType<typeof blankBuild>) {
    const chosen = Object.values(build.classes[0]?.proficiencyChoices ?? {}).flat();
    const variant = build.species?.variantAssetIds?.length;
    return {
      choices: [
        ...(build.species ? [choice(["species", "variantAssetIds"], { kind: "VARIANTS", options: [option("wood", "Waldelf"), option("high", "Hochelf")] })] : []),
        ...(build.classes.length ? [choice(["classes", 0, "proficiencyChoices", "skills"], { kind: "PROFICIENCY", choiceType: "SKILL", minimum: 2, maximum: 2, options: ["arcana", "history", "insight"].map((skill) => option(skill)) })] : []),
      ],
      computed: {
        sheet: {
          abilities: Object.entries(build.abilities).map(([ability, base]) => ({ ability, base, increase: ability === "dex" && variant ? 2 : 0, score: base })),
          skills: ["arcana", "history", "insight", "stealth"].map((skill) => ({ skill, proficiency: chosen.includes(skill) ? "PROFICIENT" : "NONE" })),
          proficiencies: { languages: ["common"] },
          hitPoints: { max: { value: 8, computed: 8 } },
        },
        spells: [],
        spellcasting: build.classes.length ? [casting("SPELLBOOK")] : [],
      },
    };
  }

  beforeEach(() => {
    api.preview.mockImplementation(async (campaignId: string, build: ReturnType<typeof blankBuild>) => preview(campaignId, build));
    api.species.mockResolvedValue(page([{ name: "Elf" }, { name: "Mensch" }]));
    api.classes.mockResolvedValue(page([{ name: "Magier" }]));
    api.backgrounds.mockResolvedValue(page([{ name: "Weiser" }]));
    api.items.mockResolvedValue(page([]));
    api.spells.mockResolvedValue(page([{ name: "Licht", level: 0 }, { name: "Schild", level: 1 }, { name: "Alarm", level: 1 }]));
  });
  const from = (values: Record<string, string>, more = {}) => characterFromTemplate(new QueryClient(), "campaign", read(values), { ...context, ...more });

  it("finds content by name, answers choices and ends at the written scores", async () => {
    const { state, carried } = await from({
      "basics.species": "Waldelf",
      "basics.class": "Magierin",
      "basics.level": "3",
      "basics.background": "Seemann",
      "abilities.dex.score": "16",
      "abilities.int.score": "17",
      "skills.arcana.proficient": "x",
      "skills.insight.proficient": "x",
      "skills.stealth.proficient": "x",
      "languages.text": "Handelssprache, Elfisch",
      "combat.hitPointsMax": "20",
      "combat.hitPointsCurrent": "11",
      "spells.0.1.name": "Licht",
      "spells.1.1.name": "Schild",
      "spells.1.1.prepared": "x",
      "spells.1.2.name": "Magisches Geschoss",
    });

    expect(state.build.species).toMatchObject({ speciesAssetId: "elf", variantAssetIds: ["wood"] });
    expect(state.build.classes).toMatchObject([{ classAssetId: "magier", level: 3, proficiencyChoices: { skills: ["arcana", "insight"] }, cantrips: ["licht"], spells: ["schild"] }]);
    expect(state.build.abilities).toMatchObject({ dex: 14, int: 17, str: 10 });
    expect(state.build.overrides).toEqual({ maxHitPoints: 20 });
    expect(carried).toMatchObject({
      hitPoints: { current: 11, temporary: 0 },
      prepared: [{ classAssetId: "magier", spellAssetId: "schild", level: 1 }],
      open: [{ field: "background", text: "Seemann" }, { field: "skills", text: "stealth" }, { field: "languages", text: "Elfisch" }],
      lostSpells: ["Magisches Geschoss"],
    });
  });

  it("doesn't take a species for one whose name only ends alike", async () => {
    const { state, carried } = await from({ "basics.species": "Halbelf" });

    expect(state.build.species).toBeNull();
    expect(carried.open).toEqual([{ field: "species", text: "Halbelf" }]);
  });

  it("keeps items and coins as lines where the player may not write them", async () => {
    const { carried } = await from({ "inventory.1.name": "Seil", "coins.gold": "5" }, { mayCarryItems: false, mayChangeState: false });

    expect(carried).toMatchObject({ items: [], coins: {}, lostItems: ["Seil", "5 GP"] });
  });
});

describe("what is written when the character is created", () => {
  const carried: CarriedSheet = {
    details: { age: "30", backstory: "Es war einmal." },
    items: [],
    coins: { GP: 5 },
    experience: 900,
    hitPoints: { current: 7, temporary: 0 },
    prepared: [{ classAssetId: "wizard", spellAssetId: "shield", level: 1 }, { classAssetId: "wizard", spellAssetId: "alarm", level: 1 }],
    open: [{ field: "species", text: "Elb" }, { field: "class", text: "Barde 1" }],
    classes: 2,
    lostItems: ["Seil"],
    lostSpells: ["Licht", "Alarm"],
  };
  const build = { ...blankBuild(), classes: [{ ...newClass(blankBuild(), "wizard"), spells: ["shield"] }] };

  it("lists what nothing fits below the backstory, as plain text", () => {
    expect(carriedBody(carried, build, [], ["Seil *neu*"], "Übrig").backstory).toBe("Es war einmal.\n\n**Übrig**\n\n- Seil \\*neu\\*");
    expect(carriedBody(carried, build, [], [], "Übrig").backstory).toBe("Es war einmal.");
  });

  it("prepares only what the class still can, up to its count", () => {
    const prepared = (mode: string, more = {}) => carriedBody(carried, build, [casting(mode, more)], [], "").carriedOver!.preparedSpells;

    expect(prepared("SPELLBOOK", { preparedSpells: 5 })).toEqual([{ classKey: "class_1", spellAssetId: "shield" }]);
    expect(prepared("PREPARED")).toEqual([{ classKey: "class_1", spellAssetId: "shield" }]);
    expect(prepared("KNOWN")).toEqual([]);
  });

  it("drops what was chosen by hand since", () => {
    expect(stillLostSpells(carried, [{ name: "licht" }])).toEqual(["Alarm"]);
    expect(stillOpen(carried, build).map((entry) => entry.field)).toEqual(["species", "class"]);
    expect(stillOpen(carried, { ...build, species: { speciesAssetId: "elf", variantAssetIds: [], size: null, choices: [] } }).map((entry) => entry.field)).toEqual(["class"]);
  });

  it("keeps scores the sheet leaves empty", () => {
    const sheet = { abilities: [{ ability: "str" as const, base: 10, increase: 1, score: 11, modifier: 0 }] };
    expect(scoresWithout(sheet, { str: 15 }, blankBuild().abilities)).toMatchObject({ str: 14, dex: 10 });
  });
});

it("reads boxes and lists of a PDF and refuses another template", async () => {
  const document = await PDFDocument.create();
  const form = document.getForm();
  const pdfPage = document.addPage();
  const name = form.createTextField("basics.name");
  name.addToPage(pdfPage);
  name.setText("Tamsin");
  for (const box of ["skills.stealth.proficient", "skills.arcana.proficient"]) form.createCheckBox(box).addToPage(pdfPage);
  form.getCheckBox("skills.stealth.proficient").check();
  const list = form.createDropdown("spellcasting.ability");
  list.addToPage(pdfPage);
  list.setOptions(["int", "wis"]);
  list.select("int");
  document.setKeywords(["questaria-template:characterSheet", "version:1"]);
  const bytes = await document.save();
  const file = { size: bytes.length, arrayBuffer: async () => bytes.slice().buffer } as unknown as Blob;

  expect([...(await readTemplate(file, "characterSheet")).values]).toEqual([["basics.name", "Tamsin"], ["skills.stealth.proficient", "x"], ["spellcasting.ability", "int"]]);
  await expect(readTemplate(file, "npc")).rejects.toMatchObject({ problem: "other", template: "characterSheet" });
});
