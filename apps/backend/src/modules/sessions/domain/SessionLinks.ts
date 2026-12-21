import { toShortId } from "#core/text/shortId";

type SessionLink = { campaignId: string; campaignSlug: string; sessionId: string; area: "player" | "campaign" };

/**
 * Where a session opens in the app: the players' area for participants (mails, letters, calendar
 * entries they get), the campaign area for game master and editors.
 */
export function sessionAppPath(input: SessionLink): string {
  const campaign = `/k/${toShortId(input.campaignId)}-${input.campaignSlug}`;
  const path = input.area === "player" ? `${campaign}/spiel/sessions` : `${campaign}/sessions`;

  return `${path}/${toShortId(input.sessionId)}`;
}

/** The same as a whole address, for what is read outside the app. */
export function sessionAppUrl(input: SessionLink & { frontendOrigin: string }): string {
  return new URL(sessionAppPath(input), input.frontendOrigin).toString();
}
