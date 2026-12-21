import { api, type ApiData, unwrap, originalApi } from "@/core/api/client";
import type { operations } from "@/core/api/generated/schema";

export type SessionListItem = ApiData<"listSessions">["data"][number];
type Session = ApiData<"getSession">;
export type FullSession = Extract<Session, { view: "FULL" }>;
export type SessionState = SessionListItem["state"];
export type SessionMode = SessionListItem["mode"];
export type SessionAnswer = NonNullable<SessionListItem["ownResponse"]>;

type ListQuery = NonNullable<operations["listSessions"]["parameters"]["query"]>;
type BodyOf<Operation extends keyof operations> = NonNullable<operations[Operation]["requestBody"]>["content"]["application/json"];
export type CreateSessionBody = BodyOf<"createSession">;
export type UpdateSessionBody = BodyOf<"updateSession">;
export type CloseSessionBody = BodyOf<"closeSession">;

/** Every session the viewer reads in one answer, newest start first (`archived`: the archived ones). */
export function listSessions(campaignId: string, query: ListQuery = {}) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/sessions", { params: { path: { campaignId }, query } }));
}

export function getSession(campaignId: string, sessionId: string, client = api) {
  return unwrap(
    client.GET("/api/v1/campaigns/{campaignId}/sessions/{sessionId}", { params: { path: { campaignId, sessionId } } }),
  );
}

/** The full view of a session for the editor (game master and editors); null otherwise. */
export async function getFullSession(campaignId: string, sessionId: string): Promise<FullSession | null> {
  const session = await getSession(campaignId, sessionId, originalApi);
  return session.view === "FULL" ? session : null;
}

export function createSession(campaignId: string, body: CreateSessionBody) {
  return unwrap(api.POST("/api/v1/campaigns/{campaignId}/sessions", { params: { path: { campaignId } }, body }));
}

/** Sends both versions of the last answer: the session's and its asset's. */
export function updateSession(campaignId: string, sessionId: string, body: UpdateSessionBody) {
  return unwrap(
    api.PATCH("/api/v1/campaigns/{campaignId}/sessions/{sessionId}", { params: { path: { campaignId, sessionId } }, body }),
  );
}

/** Sends the invitation of a draft to its participants. */
export function inviteSession(campaignId: string, sessionId: string, expectedVersion: number, invitationMessage?: string | null) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/sessions/{sessionId}/invite", {
      params: { path: { campaignId, sessionId } },
      body: { expectedVersion, ...(invitationMessage === undefined ? {} : { invitationMessage }) },
    }),
  );
}

/** Calls the session off for good; the invited hear of it. */
export function cancelSession(campaignId: string, sessionId: string, expectedVersion: number) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/sessions/{sessionId}/cancel", {
      params: { path: { campaignId, sessionId } },
      body: { expectedVersion },
    }),
  );
}

/** Closes a session that took place: duration, who came, recap, protocol and whether the participants read it. */
export function closeSession(campaignId: string, sessionId: string, body: CloseSessionBody) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/sessions/{sessionId}/close", { params: { path: { campaignId, sessionId } }, body }),
  );
}

/** Reminds the participants who haven't answered; answers whom. */
export function remindSession(campaignId: string, sessionId: string) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/sessions/{sessionId}/remind", { params: { path: { campaignId, sessionId } } }),
  );
}

/** The participant's own answer. */
export function answerSession(campaignId: string, sessionId: string, response: SessionAnswer) {
  return unwrap(
    api.PUT("/api/v1/campaigns/{campaignId}/sessions/{sessionId}/response", {
      params: { path: { campaignId, sessionId } },
      body: { response },
    }),
  );
}

/** Archives a session; it can be restored. */
export function archiveSession(campaignId: string, sessionId: string, expectedAssetVersion: number) {
  return unwrap(
    api.DELETE("/api/v1/campaigns/{campaignId}/sessions/{sessionId}", {
      params: { path: { campaignId, sessionId }, query: { expectedAssetVersion } },
    }),
  );
}

export function restoreSession(campaignId: string, sessionId: string, expectedAssetVersion: number) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/sessions/{sessionId}/restore", {
      params: { path: { campaignId, sessionId } },
      body: { expectedAssetVersion },
    }),
  );
}

/** The session as calendar file (`.ics`), downloaded with the reader's token. */
export async function downloadSessionCalendar(campaignId: string, sessionId: string, number: number): Promise<void> {
  const blob = await unwrap(
    api.GET("/api/v1/campaigns/{campaignId}/sessions/{sessionId}/calendar", {
      params: { path: { campaignId, sessionId } },
      parseAs: "blob",
    }) as Promise<{ data?: Blob; error?: unknown; response: Response }>,
  );
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `session-${number}.ics`;
  link.click();
  // Firefox and Safari read the address only after the click returned: it goes a moment later.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export type UpcomingSession = ApiData<"listMySessions">["upcoming"][number];
export type CampaignSessionDates = ApiData<"listMySessions">["campaigns"][number];

/** The dashboard's sessions across the account's campaigns: those to come, and per campaign next and last played. */
export function listMySessions() {
  return unwrap(api.GET("/api/v1/me/sessions"));
}
