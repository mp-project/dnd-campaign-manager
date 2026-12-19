import { line, markdown } from "#core/content/contentTexts";
import { factions } from "#src/modules/factions/domain/entities/FactionsTable";

/** The texts a translation may hold (`ContentTypeDefinition.texts`). */
export const FACTION_TEXTS = {
  table: factions,
  fields: {
    epithet: line(160),
    emblem: line(500),
    motto: line(200),
    goals: markdown(5000),
    description: markdown(50000),
    secret: markdown(20000),
    gmNotes: markdown(20000),
  },
};
