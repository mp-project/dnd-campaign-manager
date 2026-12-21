import { line, markdown } from "#core/content/contentTexts";
import { actors, STAT_BLOCK_TEXTS } from "#src/modules/actors/index";
import { npcs } from "#src/modules/npcs/domain/entities/NpcsTable";

/** The texts a translation may hold (`ContentTypeDefinition.texts`). */
export const NPC_TEXTS = {
  table: npcs,
  parts: { [STAT_BLOCK_TEXTS]: actors },
  fields: {
    roleLabel: line(80),
    speciesText: line(80),
    epithet: line(160),
    appearance: markdown(2000),
    voice: line(500),
    description: markdown(50000),
    secret: markdown(20000),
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
