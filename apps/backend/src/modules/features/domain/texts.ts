import { line, markdown } from "#core/content/contentTexts";
import { features } from "#src/modules/features/domain/entities/FeaturesTable";

/** The texts a translation may hold (`ContentTypeDefinition.texts`). */
export const FEATURE_TEXTS = {
  table: features,
  fields: {
    description: markdown(50000),
    "choices.*.label": line(160),
    "choices.*.options.*.label": line(160),
    "resources.*.name": line(160),
    "activations.*.trigger": line(500),
    "effects.*.payload.message": line(2000),
    "sections.*.title": line(160),
    "sections.*.content": markdown(20000),
  },
};
