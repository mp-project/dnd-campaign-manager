import { line, markdown } from "#core/content/contentTexts";
import { backgrounds } from "#src/modules/backgrounds/domain/entities/BackgroundsTable";

/** The texts a translation may hold (`ContentTypeDefinition.texts`). */
export const BACKGROUND_TEXTS = {
  table: backgrounds,
  fields: {
    description: markdown(50000),
    "sections.*.title": line(160),
    "sections.*.content": markdown(20000),
    "equipmentOptions.*.name": line(160),
    "promptTables.*.title": line(160),
    "promptTables.*.options.*.text": line(1000),
  },
};
