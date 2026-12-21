import { line, markdown } from "#core/content/contentTexts";
import { subclasses } from "#src/modules/subclasses/domain/entities/SubclassesTable";

/** The texts a translation may hold (`ContentTypeDefinition.texts`). */
export const SUBCLASS_TEXTS = {
  table: subclasses,
  fields: {
    description: markdown(50000),
    "progressionTracks.*.label": line(160),
    "progressionTracks.*.unit": line(20),
    "progressionTracks.*.values.*.value": line(100),
    "choices.*.label": line(160),
    "choices.*.options.*.label": line(160),
  },
};
