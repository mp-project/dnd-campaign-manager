import { infiniteQueryOptions, queryOptions } from "@tanstack/vue-query";

import { cachePolicy } from "@/core/api/cachePolicy";
import { originalApi } from "@/core/api/client";
import { campaignKey } from "@/core/api/queryClient";

import { getNote, listNotes, type NotesFilter } from "./api";

const PAGE_SIZE = 30;

/** Pages of the notes the viewer reads, pinned first; realtime (`notes`) reloads them. */
export function notesQuery(campaignId: string, filter: NotesFilter) {
  return infiniteQueryOptions({
    queryKey: campaignKey(campaignId, "notes", "list", filter),
    queryFn: ({ pageParam }) => listNotes(campaignId, { ...filter, limit: PAGE_SIZE, ...(pageParam ? { cursor: pageParam } : {}) }),
    initialPageParam: "",
    getNextPageParam: (page) => page.pageInfo.nextCursor ?? undefined,
    ...cachePolicy("list"),
  });
}

/** One note with its text, in the view the viewer gets (full for those who may change it). */
export function noteQuery(campaignId: string, noteId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "notes", "detail", noteId),
    queryFn: () => getNote(campaignId, noteId),
    ...cachePolicy("content"),
  });
}

/** A note as its author wrote it, for its editor. */
export function editableNoteQuery(campaignId: string, noteId: string) {
  return queryOptions({
    queryKey: campaignKey(campaignId, "notes", "editable", noteId),
    queryFn: () => getNote(campaignId, noteId, originalApi),
    ...cachePolicy("private"),
  });
}
