import { line, markdown } from "#core/content/contentTexts";
import { encounters } from "#src/modules/encounters/domain/entities/EncountersTable";

/** The texts a translation may hold (`ContentTypeDefinition.texts`). */
export const ENCOUNTER_TEXTS = {
  table: encounters,
  fields: {
    triggerText: line(500),
    description: markdown(50000),
    "phases.*.name": line(120),
    "phases.*.text": markdown(5000),
    "challenges.*.name": line(120),
    "challenges.*.note": line(1000),
    "rewards.other": line(500),
    gmNotes: markdown(20000),
  },
};
