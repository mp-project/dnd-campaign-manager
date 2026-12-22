import { describe, expect, it } from "vitest";

import { SKILLS } from "@/core/rules/vocabulary";
import de from "@/modules/guides/locales/de.json";
import en from "@/modules/guides/locales/en.json";
import { TEMPLATES } from "@/modules/guides/templates/catalog";
import { sectionsOf, type SheetSection, SHEETS } from "@/modules/guides/templates/sheets";

type Texts = { sheet: Record<string, { title: string; fields?: Record<string, string> }>; steps: object; faq: object; example?: object };

const fieldsOf = (section: SheetSection) =>
  section.kind === "fields" ? section.fields.map((field) => field.id) : section.kind === "table" || section.kind === "spells" ? section.columns.map((column) => column.id) : [];

describe.each([
  ["de", de.templates],
  ["en", en.templates],
])("template texts (%s)", (_, templates) => {
  it.each(TEMPLATES.map((template) => [template.id, template] as const))("%s: exactly the texts its page and sheet show", (id, template) => {
    const texts = templates[id] as unknown as Texts;
    const sections = sectionsOf(SHEETS[id]);

    expect(Object.keys(texts.sheet).sort()).toEqual(sections.map((section) => section.id).sort());
    for (const section of sections) {
      expect(Object.keys(texts.sheet[section.id]!.fields ?? {}).sort(), section.id).toEqual(fieldsOf(section).sort());
    }
    expect(Object.keys(texts.steps)).toHaveLength(template.steps);
    expect(Object.keys(texts.faq)).toHaveLength(template.questions * 2);
    expect(Object.keys(texts.example ?? {})).toHaveLength(template.examples ? template.examples * 2 + 1 : 0);
  });
});

describe("sheets", () => {
  it.each(TEMPLATES.map((template) => [template.id]))("%s: names every section and field once", (id) => {
    const names = sectionsOf(SHEETS[id]).flatMap((section) => [section.id, ...fieldsOf(section).map((field) => `${section.id}.${field}`)]);
    expect(new Set(names).size).toBe(names.length);
  });

  it("asks for every skill of the rules on the character sheet", () => {
    const skills = sectionsOf(SHEETS.characterSheet).find((section) => section.id === "skills");
    expect(skills?.kind === "table" && skills.rows).toEqual(expect.arrayContaining([...SKILLS]));
    expect(skills?.kind === "table" && (skills.rows as readonly string[]).length).toBe(SKILLS.length);
  });
});
