import { line, markdown } from "#core/content/contentTexts";
import { spells, spellLists } from "#src/modules/spells/domain/entities/SpellsTable";

/** The texts a translation may hold (`ContentTypeDefinition.texts`). */
export const SPELL_TEXTS = {
  table: spells,
  fields: {
    description: markdown(50000),
    higherLevelDescription: markdown(50000),
    castingTrigger: line(500),
    "materials.*.description": line(500),
    "requirements.*.details": line(500),
    "targets.*.description": line(500),
    "choices.*.label": line(160),
    "choices.*.options.*.label": line(160),
    "effects.*.payload.message": line(2000),
    "sections.*.title": line(160),
    "sections.*.content": markdown(20000),
  },
};

/** The texts a translation may hold (`ContentTypeDefinition.texts`). */
export const SPELL_LIST_TEXTS = {
  table: spellLists,
  fields: {
    description: markdown(50000),
  },
};
