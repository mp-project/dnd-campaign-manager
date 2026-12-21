import { TEMPLATES, type TemplateId } from "./catalog";
import { fieldNamesOf, SHEET_VERSION, SHEETS } from "./sheets";

/** What one of our template PDFs holds: its written fields by name (`person.name`), trimmed, empty ones left out. */
export type FilledTemplate = { id: TemplateId; values: ReadonlyMap<string, string> };

/**
 * Why a file can't be read: no readable PDF, no form fields (printed or scanned), somebody else's
 * form, a sheet newer than this app, or nothing written in it.
 */
export type TemplateProblem = "unreadable" | "noFields" | "foreign" | "newer" | "empty";

export class TemplateReadError extends Error {
  constructor(readonly problem: TemplateProblem) {
    super(problem);
  }
}

const MAX_BYTES = 30 * 1024 * 1024;

/**
 * Reads the fields of a filled template PDF in the browser; the file goes nowhere. The sheet is told
 * by the mark in the keywords, or by its field names, since some programs drop the keywords when
 * saving. The PDF library is a chunk of its own, loaded with the first file.
 */
export async function readTemplate(file: Blob): Promise<FilledTemplate> {
  if (file.size > MAX_BYTES) throw new TemplateReadError("unreadable");
  const { PDFDocument, PDFTextField } = await import("pdf-lib");
  let document;
  try {
    document = await PDFDocument.load(await file.arrayBuffer(), { updateMetadata: false });
  } catch {
    throw new TemplateReadError("unreadable");
  }

  const fields = document.getForm().getFields();
  if (!fields.length) throw new TemplateReadError("noFields");

  const keywords = document.getKeywords() ?? "";
  const id = markedTemplate(keywords) ?? templateByFields(fields.map((field) => field.getName()));
  if (!id) throw new TemplateReadError("foreign");
  if (Number(/version:(\d+)/.exec(keywords)?.[1] ?? SHEET_VERSION) > SHEET_VERSION) throw new TemplateReadError("newer");

  const values = new Map<string, string>();
  for (const field of fields) {
    if (!(field instanceof PDFTextField)) continue;
    const text = textOf(field);
    if (text) values.set(field.getName(), text);
  }
  if (!values.size) throw new TemplateReadError("empty");
  return { id, values };
}

/** A field's text; one a program saved as rich text can't be read and counts as empty. */
function textOf(field: { getText(): string | undefined }): string {
  try {
    return (field.getText() ?? "").replace(/\r\n?/g, "\n").trim();
  } catch {
    return "";
  }
}

function markedTemplate(keywords: string): TemplateId | null {
  const mark = /questaria-template:(\w+)/.exec(keywords)?.[1];
  return TEMPLATES.find((template) => template.id === mark)?.id ?? null;
}

function templateByFields(names: readonly string[]): TemplateId | null {
  const found = new Set(names);
  return TEMPLATES.find(({ id }) => fieldNamesOf(SHEETS[id]).every((name) => found.has(name)))?.id ?? null;
}
