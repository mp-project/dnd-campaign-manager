import { toShortId } from "#core/text/shortId";

/**
 * Where a session opens in the app: the players' area for participants (mails, letters, calendar
 * entries they get), the campaign area for game master and editors.
 */
export function sessionAppUrl(input: {
  frontendOrigin: string;
  campaignId: string;
  campaignSlug: string;
  sessionId: string;
  area: "player" | "campaign";
}): string {
  const campaign = `/k/${toShortId(input.campaignId)}-${input.campaignSlug}`;
  const path = input.area === "player" ? `${campaign}/spiel/sessions` : `${campaign}/sessions`;

  return new URL(`${path}/${toShortId(input.sessionId)}`, input.frontendOrigin).toString();
}
