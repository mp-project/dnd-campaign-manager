export type LinkKind = "guide" | "template" | "tool";
export type Inline = { kind: "text" | "strong" | "em"; text: string } | { kind: "link"; text: string; to: LinkKind; id: string };
export type Block =
  | { kind: "heading"; id: string; text: string }
  | { kind: "paragraph"; text: Inline[] }
  | { kind: "list"; ordered: boolean; checks: boolean; items: Inline[][] }
  | { kind: "table"; head: Inline[][]; rows: Inline[][][] }
  | { kind: "quote"; paragraphs: Inline[][] }
  | { kind: "figure"; alt: string; name: string };
export type ArticleText = {
  title: string;
  description: string;
  name: string;
  subline: string;
  lead: string;
  audience: Inline[];
  bridge: string;
  blocks: Block[];
  faq: { question: string; answer: string }[];
};

const UMLAUTS: Record<string, string> = { ä: "ae", ö: "oe", ü: "ue", ß: "ss" };

/** The anchor of a heading: "Wie beginnt die erste Szene?" is `wie-beginnt-die-erste-szene`. */
const anchorOf = (heading: string) =>
  heading
    .toLowerCase()
    .replace(/[äöüß]/g, (letter) => UMLAUTS[letter]!)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** `**strong**`, `*em*` and `[text](guide:…|template:…|tool:…)` of one line. */
export function inlineOf(line: string): Inline[] {
  return line.split(/(\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\((?:guide|template|tool):\w+\))/).flatMap((part): Inline[] => {
    if (!part) return [];
    const link = /^\[([^\]]+)\]\((guide|template|tool):(\w+)\)$/.exec(part);
    if (link) return [{ kind: "link", text: link[1]!, to: link[2] as LinkKind, id: link[3]! }];
    if (part.startsWith("**")) return [{ kind: "strong", text: part.slice(2, -2) }];
    if (part.startsWith("*") && part.length > 1) return [{ kind: "em", text: part.slice(1, -1) }];
    return [{ kind: "text", text: part }];
  });
}

const cellsOf = (row: string) => row.split("|").slice(1, -1).map((cell) => inlineOf(cell.trim()));

function blockOf(source: string): Block {
  const lines = source.split("\n");
  const first = lines[0]!;
  if (first.startsWith("## ")) return { kind: "heading", id: anchorOf(first.slice(3)), text: first.slice(3) };
  const figure = /^!\[([^\]]+)\]\(figure:([\w-]+)\)$/.exec(source);
  if (figure) return { kind: "figure", alt: figure[1]!, name: figure[2]! };
  if (first.startsWith("|")) return { kind: "table", head: cellsOf(first), rows: lines.slice(2).map(cellsOf) };
  if (first.startsWith(">")) {
    const text = lines.map((line) => line.replace(/^> ?/, "")).join("\n");
    return { kind: "quote", paragraphs: text.split(/\n{2,}/).map((part) => inlineOf(part.replaceAll("\n", " "))) };
  }
  const marker = /^(?:- \[ \] |- |\d+\. )/;
  if (marker.test(first)) {
    return { kind: "list", ordered: /^\d/.test(first), checks: first.startsWith("- [ ]"), items: lines.map((line) => inlineOf(line.replace(marker, ""))) };
  }
  return { kind: "paragraph", text: inlineOf(lines.join(" ")) };
}

const blocksIn = (source: string) => source.trim().split(/\n{2,}/).filter(Boolean);

/**
 * A guide as written in its Markdown file: the head (`---`, one `key: value` per line), the text
 * and, after `=== faq`, the questions (`###`) with one paragraph as answer each. Only the few forms
 * the guides use are known: `##` headings, paragraphs, lists, tables, quotes, figures.
 */
export function parseArticle(source: string): ArticleText {
  const [, head = "", body = ""] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(source.replaceAll("\r\n", "\n")) ?? [];
  const meta = Object.fromEntries(head.split("\n").map((line) => [line.slice(0, line.indexOf(":")), line.slice(line.indexOf(":") + 1).trim()]));
  const [text = "", questions = ""] = body.split(/^=== faq$/m);
  const entries = blocksIn(questions);
  return {
    title: meta.title ?? "",
    description: meta.description ?? "",
    name: meta.name ?? "",
    subline: meta.subline ?? "",
    lead: meta.lead ?? "",
    audience: inlineOf(meta.audience ?? ""),
    bridge: meta.bridge ?? "",
    blocks: blocksIn(text).map(blockOf),
    faq: entries.flatMap((entry, index) => (entry.startsWith("### ") ? [{ question: entry.slice(4), answer: entries[index + 1] ?? "" }] : [])),
  };
}
