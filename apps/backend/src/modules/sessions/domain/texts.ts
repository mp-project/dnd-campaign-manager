import { line, markdown } from "#core/content/contentTexts";
import { sessions } from "#src/modules/sessions/domain/entities/SessionsTable";

/** The texts a translation may hold (`ContentTypeDefinition.texts`). */
export const SESSION_TEXTS = {
  table: sessions,
  fields: {
    place: line(200),
    announcement: markdown(10000),
    agenda: markdown(20000),
    invitationMessage: line(2000),
    recap: markdown(2000),
    protocol: markdown(50000),
  },
};
