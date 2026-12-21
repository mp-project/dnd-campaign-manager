import { line, markdown } from "#core/content/contentTexts";
import { classes } from "#src/modules/classes/domain/entities/ClassesTable";

/** The texts a translation may hold (`ContentTypeDefinition.texts`). */
export const CLASS_TEXTS = {
  table: classes,
  fields: {
    description: markdown(50000),
    "progressionTracks.*.label": line(160),
    "progressionTracks.*.unit": line(20),
    "progressionTracks.*.values.*.value": line(100),
    "startingEquipment.*.name": line(160),
    "choices.*.label": line(160),
    "choices.*.options.*.label": line(160),
  },
};
