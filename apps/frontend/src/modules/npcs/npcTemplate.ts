import type { NpcAttitude } from "./api";
import type { NpcForm } from "./npcEditing";
import { foldText } from "@/core/search/settledTerm";

type Named = { assetId: string; name: string };

/** What the campaign offers to match the sheet's free text with. */
export type NpcTemplateContext = {
  places: readonly Named[];
  species: readonly Named[];
  /** Headings of what goes into the game master's notes. */
  headings: Record<NoteHeading, string>;
};
type NoteHeading = "wants" | "offers" | "otherwise" | "connections" | "notes";

/** A field whose text fits nothing for sure; the editor asks to choose it by hand. */
type OpenField = { field: "place" | "attitude"; text: string };
export type NpcTemplateDraft = { form: Partial<NpcForm>; open: readonly OpenField[] };

/** Attitudes as people write them on the German or the English sheet, whatever the app's language is. */
const ATTITUDE_WORDS: Record<NpcAttitude, readonly string[]> = {
  HOSTILE: ["feindlich", "feindselig", "hostile"],
  SUSPICIOUS: ["misstrauisch", "suspicious"],
  NEUTRAL: ["neutral"],
  FRIENDLY: ["freundlich", "friendly"],
  ALLIED: ["verbündet", "allied"],
};

const CONNECTION_ROWS = 4;

/** The one entry with that name; null for none or several. */
function onlyNamed(entries: readonly Named[], name: string): Named | null {
  const wanted = foldText(name);
  const matches = entries.filter((entry) => foldText(entry.name) === wanted);
  return matches.length === 1 ? matches[0]! : null;
}

function attitudeOf(text: string): NpcAttitude | null {
  const written = foldText(text);
  const found = Object.entries(ATTITUDE_WORDS).find(([, words]) => words.some((word) => foldText(word) === written));
  return (found?.[0] as NpcAttitude | undefined) ?? null;
}

/**
 * The person form's values from a filled NPC sheet. Place and species are taken over when exactly
 * one of the campaign has that name; a species stays as text otherwise. What the app has no field
 * for goes into the game master's notes, each under its heading, so players never see it.
 */
export function npcFormFromTemplate(values: ReadonlyMap<string, string>, { places, species, headings }: NpcTemplateContext): NpcTemplateDraft {
  const form: Partial<NpcForm> = {};
  const open: OpenField[] = [];
  const text = (name: string) => values.get(name) ?? "";
  const paragraphs = (...parts: string[]) => parts.filter(Boolean).join("\n\n");

  form.name = text("person.name");
  form.epithet = text("person.epithet");
  form.roleLabel = text("person.role");
  form.secret = text("core.hides");
  form.appearance = text("portrayal.appearance");
  form.voice = paragraphs(text("portrayal.voice"), text("portrayal.line"));

  const kind = text("person.species");
  if (kind) {
    const match = onlyNamed(species, kind);
    Object.assign(form, match ? { speciesSource: "COMPENDIUM", speciesAssetId: match.assetId } : { speciesSource: "TEXT", speciesText: kind });
  }

  const place = text("person.place");
  if (place) {
    const match = onlyNamed(places, place);
    if (match) form.locationAssetId = match.assetId;
    else open.push({ field: "place", text: place });
  }

  const attitude = text("person.attitude");
  if (attitude) {
    const match = attitudeOf(attitude);
    if (match) form.attitude = match;
    else open.push({ field: "attitude", text: attitude });
  }

  const connections = Array.from({ length: CONNECTION_ROWS }, (_, index) =>
    [text(`connections.${index + 1}.name`), text(`connections.${index + 1}.relationship`)].filter(Boolean).join(": "),
  )
    .filter(Boolean)
    .map((line) => `- ${line}`)
    .join("\n");
  const note = (heading: NoteHeading, body: string) => (body ? `${headings[heading]}\n${body}` : "");
  form.gmNotes = paragraphs(
    note("wants", text("core.wants")),
    note("offers", text("play.offers")),
    note("otherwise", text("play.otherwise")),
    note("connections", connections),
    note("notes", text("play.notes")),
  );
  return { form, open };
}
