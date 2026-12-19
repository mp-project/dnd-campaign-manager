import { line, markdown } from "#core/content/contentTexts";
import { items } from "#src/modules/items/domain/entities/ItemsTable";

/** The texts a translation may hold (`ContentTypeDefinition.texts`). */
export const ITEM_TEXTS = {
  table: items,
  fields: {
    description: markdown(50000),
    toolUses: markdown(50000),
    attunementPrerequisite: line(500),
    "recharge.note": line(2000),
    "effects.*.label": line(160),
    "effects.*.payload.message": line(2000),
    "sentience.alignment": line(60),
    "sentience.communication": line(2000),
    "sentience.senses": line(2000),
    "sentience.personality": line(2000),
    "sentience.purpose": line(2000),
    "sentience.conflict": line(2000),
    gmNotes: markdown(50000),
  },
};
