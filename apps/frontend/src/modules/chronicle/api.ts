import { api, type ApiData, unwrap } from "@/core/api/client";
import type { operations } from "@/core/api/generated/schema";

export type ChronicleEntry = ApiData<"listChronicle">["data"][number];
export type ChronicleKind = ChronicleEntry["kind"];
export type ChronicleVisibility = ChronicleEntry["visibility"];

type ListQuery = NonNullable<operations["listChronicle"]["parameters"]["query"]>;
/** The list's filters; paging is the query's. */
export type ChronicleFilter = Omit<ListQuery, "limit" | "cursor">;

type BodyOf<Operation extends keyof operations> = NonNullable<operations[Operation]["requestBody"]>["content"]["application/json"];
export type CreateChronicleEntryBody = BodyOf<"createChronicleEntry">;
export type UpdateChronicleEntryBody = BodyOf<"updateChronicleEntry">;

/** A page of the chronicle, newest first; players get the entries shown to them. */
export function listChronicle(campaignId: string, query: ListQuery) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/chronicle", { params: { path: { campaignId }, query } }));
}

/** A written entry (game master and editors); without `sessionId` it goes to the session of its time. */
export function createChronicleEntry(campaignId: string, body: CreateChronicleEntryBody) {
  return unwrap(api.POST("/api/v1/campaigns/{campaignId}/chronicle", { params: { path: { campaignId } }, body }));
}

/** Changes an entry at its version (412 otherwise); a recorded one only its session, readers and thread. */
export function updateChronicleEntry(campaignId: string, entryId: string, body: UpdateChronicleEntryBody) {
  return unwrap(
    api.PATCH("/api/v1/campaigns/{campaignId}/chronicle/{entryId}", { params: { path: { campaignId, entryId } }, body }),
  );
}

/** Deletes an entry for good at its version. */
export function deleteChronicleEntry(campaignId: string, entryId: string, expectedVersion: number) {
  return unwrap(
    api.DELETE("/api/v1/campaigns/{campaignId}/chronicle/{entryId}", {
      params: { path: { campaignId, entryId }, query: { expectedVersion } },
    }),
  );
}
