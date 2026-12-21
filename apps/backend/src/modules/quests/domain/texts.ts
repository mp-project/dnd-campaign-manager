import { line, markdown } from "#core/content/contentTexts";
import { quests } from "#src/modules/quests/domain/entities/QuestsTable";

/** The texts a translation may hold (`ContentTypeDefinition.texts`). */
export const QUEST_TEXTS = {
  table: quests,
  fields: {
    description: markdown(50000),
    "goals.*.text": line(500),
    "prerequisites.*.text": line(300),
    "rewards.other": line(500),
    gmNotes: markdown(20000),
  },
};
