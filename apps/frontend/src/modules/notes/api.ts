import { api, type ApiData, unwrap } from "@/core/api/client";
import type { operations } from "@/core/api/generated/schema";

type BodyOf<Operation extends keyof operations> = NonNullable<
  operations[Operation]["requestBody"]
>["content"]["application/json"];

export type Note = ApiData<"getNote">;
export type FullNote = Extract<Note, { view: "FULL" }>;
export type NoteListItem = ApiData<"listNotes">["data"][number];
export type NotePage = ApiData<"listNotes">;
export type NotesFilter = Partial<Omit<NonNullable<operations["listNotes"]["parameters"]["query"]>, "cursor" | "limit">>;
export type NoteCategory = FullNote["category"];
export type NoteVisibility = FullNote["visibility"];
export type CreateNoteBody = BodyOf<"createNote">;
export type UpdateNoteBody = BodyOf<"updateNote">;

export function listNotes(campaignId: string, query: NotesFilter & { limit: number; cursor?: string }) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/notes", { params: { path: { campaignId }, query } }));
}

export function getNote(campaignId: string, noteId: string) {
  return unwrap(api.GET("/api/v1/campaigns/{campaignId}/notes/{noteId}", { params: { path: { campaignId, noteId } } }));
}

export function createNote(campaignId: string, body: CreateNoteBody) {
  return unwrap(api.POST("/api/v1/campaigns/{campaignId}/notes", { params: { path: { campaignId } }, body }));
}

/** Sends both versions of the last answer: the note's and its asset's. */
export function updateNote(campaignId: string, noteId: string, body: UpdateNoteBody) {
  return unwrap(
    api.PATCH("/api/v1/campaigns/{campaignId}/notes/{noteId}", { params: { path: { campaignId, noteId } }, body }),
  );
}

/** Archives the note; it can be restored. */
export function archiveNote(campaignId: string, noteId: string, expectedAssetVersion: number) {
  return unwrap(
    api.DELETE("/api/v1/campaigns/{campaignId}/notes/{noteId}", {
      params: { path: { campaignId, noteId }, query: { expectedAssetVersion } },
    }),
  );
}

export function restoreNote(campaignId: string, noteId: string, expectedAssetVersion: number) {
  return unwrap(
    api.POST("/api/v1/campaigns/{campaignId}/notes/{noteId}/restore", {
      params: { path: { campaignId, noteId } },
      body: { expectedAssetVersion },
    }),
  );
}
