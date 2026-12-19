import { line, markdown } from "#core/content/contentTexts";
import { characters } from "#src/modules/characters/domain/entities/CharactersTable";

/** The texts a translation may hold (`ContentTypeDefinition.texts`). */
export const CHARACTER_TEXTS = {
  table: characters,
  fields: {
    age: line(60),
    height: line(60),
    weight: line(60),
    appearance: markdown(5000),
    personality: markdown(5000),
    ideals: markdown(5000),
    bonds: markdown(5000),
    flaws: markdown(5000),
    backstory: markdown(50000),
    gmNotes: markdown(50000),
  },
};
