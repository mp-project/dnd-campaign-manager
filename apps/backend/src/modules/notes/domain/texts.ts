import { markdown } from "#core/content/contentTexts";
import { notes } from "#src/modules/notes/domain/entities/NotesTable";

/** The texts a translation may hold (`ContentTypeDefinition.texts`). */
export const NOTE_TEXTS = {
  table: notes,
  fields: {
    content: markdown(100000),
    gmNotes: markdown(20000),
  },
};
