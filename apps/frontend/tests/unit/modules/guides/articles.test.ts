import { describe, expect, it } from "vitest";

import { type ArticleText, type Block, type Inline, inlineOf, parseArticle } from "@/modules/guides/articles/articleText";
import { type ArticleId, ARTICLES } from "@/modules/guides/articles/catalog";
import { TEMPLATES } from "@/modules/guides/templates/catalog";
import { TOOLS } from "@/modules/guides/tools/catalog";

const files = import.meta.glob<string>("../../../../src/modules/guides/articles/*/*.md", { query: "?raw", import: "default", eager: true });
const textOf = (id: ArticleId, language: "de" | "en"): ArticleText => parseArticle(files[`../../../../src/modules/guides/articles/${language}/${id}.md`]!);

const TARGETS = {
  guide: ARTICLES.map((entry) => entry.id) as string[],
  template: TEMPLATES.map((entry) => entry.id) as string[],
  tool: TOOLS.map((entry) => entry.id) as string[],
};

function linesOf(block: Block): Inline[][] {
  switch (block.kind) {
    case "paragraph":
      return [block.text];
    case "list":
      return block.items;
    case "quote":
      return block.paragraphs;
    case "table":
      return [...block.head, ...block.rows.flat()];
    default:
      return [];
  }
}
const linesIn = (text: ArticleText) => [text.audience, ...text.blocks.flatMap(linesOf)];
const linksIn = (text: ArticleText) => linesIn(text).flat().filter((part) => part.kind === "link");
const shapeOf = (block: Block) => {
  if (block.kind === "list") return `list:${block.ordered}:${block.checks}:${block.items.length}`;
  if (block.kind === "table") return `table:${block.head.length}:${block.rows.length}`;
  if (block.kind === "quote") return `quote:${block.paragraphs.length}`;
  return block.kind === "figure" ? `figure:${block.name}` : block.kind;
};

describe.each(ARTICLES.map((entry) => entry.id))("guide %s", (id) => {
  const texts = { de: textOf(id, "de"), en: textOf(id, "en") };

  it.each(["de", "en"] as const)("is complete in %s", (language) => {
    const text = texts[language];
    const { title, description, name, subline, lead, bridge } = text;
    for (const value of [title, description, name, subline, lead, bridge]) expect(value).not.toBe("");
    expect(text.audience.length).toBeGreaterThan(0);
    expect(text.faq.length).toBeGreaterThan(2);
    for (const entry of text.faq) expect(entry.answer).toMatch(/^[^#]/);

    const anchors = text.blocks.flatMap((block) => (block.kind === "heading" ? [block.id] : []));
    expect(new Set(anchors).size).toBe(anchors.length);
    for (const anchor of anchors) expect(anchor).toMatch(/^[a-z][a-z0-9-]*$/);
    for (const link of linksIn(text)) if (link.kind === "link") expect(TARGETS[link.to]).toContain(link.id);
    for (const block of text.blocks) if (block.kind === "table") for (const row of block.rows) expect(row).toHaveLength(block.head.length);
  });

  it.each(["de", "en"] as const)("leaves no markup unread in %s", (language) => {
    const { name, lead, bridge, faq } = texts[language];
    const plain = [name, lead, bridge, ...faq.flatMap((entry) => [entry.question, entry.answer]), ...linesIn(texts[language]).flat().map((part) => part.text)];
    for (const text of plain) expect(text).not.toMatch(/\*|\]\(|^[>#|]/);
  });

  it("says the same in both languages", () => {
    expect(texts.en.blocks.map(shapeOf)).toEqual(texts.de.blocks.map(shapeOf));
    expect(texts.en.faq).toHaveLength(texts.de.faq.length);
    expect(linksIn(texts.en).map((link) => link.kind === "link" && link.id)).toEqual(linksIn(texts.de).map((link) => link.kind === "link" && link.id));
  });
});

describe("inline text", () => {
  it("reads emphasis and links and keeps the spaces between them", () => {
    expect(inlineOf("Ein **Kern**, *kurz*, im [Bogen](template:npc).")).toEqual([
      { kind: "text", text: "Ein " },
      { kind: "strong", text: "Kern" },
      { kind: "text", text: ", " },
      { kind: "em", text: "kurz" },
      { kind: "text", text: ", im " },
      { kind: "link", text: "Bogen", to: "template", id: "npc" },
      { kind: "text", text: "." },
    ]);
  });
});
