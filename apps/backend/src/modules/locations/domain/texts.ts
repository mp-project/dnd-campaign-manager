import { line, markdown } from "#core/content/contentTexts";
import { locations } from "#src/modules/locations/domain/entities/LocationsTable";

/** The texts a translation may hold (`ContentTypeDefinition.texts`). */
export const LOCATION_TEXTS = {
  table: locations,
  fields: {
    epithet: line(160),
    accessCondition: line(2000),
    description: markdown(50000),
    "connections.*.note": line(500),
    secret: markdown(20000),
    gmNotes: markdown(20000),
  },
};
