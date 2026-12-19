import { line, markdown } from "#core/content/contentTexts";
import { feats } from "#src/modules/feats/domain/entities/FeatsTable";

/** The texts a translation may hold (`ContentTypeDefinition.texts`). */
export const FEAT_TEXTS = {
  table: feats,
  fields: {
    description: markdown(50000),
    "prerequisites.**.description": line(500),
    "choices.*.label": line(160),
    "choices.*.options.*.label": line(160),
  },
};
