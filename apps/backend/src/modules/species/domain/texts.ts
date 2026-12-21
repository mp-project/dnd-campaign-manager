import { line, markdown } from "#core/content/contentTexts";
import { species, speciesVariants } from "#src/modules/species/domain/entities/SpeciesTable";

/** The texts a translation may hold (`ContentTypeDefinition.texts`). */
export const SPECIES_TEXTS = {
  table: species,
  fields: {
    description: markdown(50000),
    "ageProfile.notes": line(2000),
    "physicalProfile.notes": line(2000),
    "variantGroups.*.name": line(160),
    "textSections.*.title": line(160),
    "textSections.*.content": markdown(20000),
  },
};

/** The texts a translation may hold (`ContentTypeDefinition.texts`). */
export const SPECIES_VARIANT_TEXTS = {
  table: speciesVariants,
  fields: {
    description: markdown(50000),
  },
};
