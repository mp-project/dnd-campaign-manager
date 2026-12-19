import { line, markdown } from "#core/content/contentTexts";
import { actors, STAT_BLOCK_TEXTS } from "#src/modules/actors/index";
import { monsters } from "#src/modules/monsters/domain/entities/MonstersTable";

/** The texts a translation may hold (`ContentTypeDefinition.texts`). */
export const MONSTER_TEXTS = {
  table: monsters,
  parts: { [STAT_BLOCK_TEXTS]: actors },
  fields: {
    epithet: line(160),
    description: markdown(20000),
    "statBlock.creatureSubtype": line(80),
    "statBlock.combat.armorClassNote": line(160),
    "statBlock.senses.*.note": line(300),
    "statBlock.languages.note": line(300),
    "statBlock.defenses.*.target": line(40),
    "statBlock.defenses.*.note": line(300),
    "statBlock.traits.*.name": line(160),
    "statBlock.traits.*.description": markdown(5000),
    gmNotes: markdown(20000),
  },
};
