import { line, markdown } from "#core/content/contentTexts";
import { storylines, storylineSections } from "#src/modules/storylines/domain/entities/StorylinesTable";

/** The texts a translation may hold (`ContentTypeDefinition.texts`). */
export const STORYLINE_TEXTS = {
  table: storylines,
  fields: {
    description: markdown(50000),
    "acts.*.title": line(120),
    "acts.*.summary": line(500),
    "routes.*.name": line(60),
    "routes.*.description": line(200),
    "connections.*.note": line(200),
    gmNotes: markdown(20000),
  },
};

/** The texts a translation may hold (`ContentTypeDefinition.texts`). */
export const STORYLINE_SECTION_TEXTS = {
  table: storylineSections,
  fields: {
    description: markdown(50000),
    readAloud: markdown(20000),
    "steps.*.title": line(120),
    "steps.*.description": markdown(2000),
    "outcomes.*.label": line(80),
    "effects.*.note": line(200),
    "variants.*.label": line(80),
    "variants.*.readAloud": markdown(20000),
    "variants.*.description": markdown(50000),
    "variants.*.steps.*.title": line(120),
    "variants.*.steps.*.description": markdown(2000),
    epilogue: markdown(20000),
    "variants.*.gmNotes": markdown(20000),
    gmNotes: markdown(20000),
  },
};
