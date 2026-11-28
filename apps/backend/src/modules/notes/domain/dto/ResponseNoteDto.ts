import { z } from "zod";

import { baseEntityResponseDto, isoDateTimeDto, standardListResponseDto } from "#core/http/dto";
import { createStandardListResponse, encodePaginationCursor } from "#core/http/listResponse";
import { NoteBaseSchema } from "#src/modules/notes/domain/dto/BaseNoteDto";
import { renderSafeMarkdown } from "#core/text/safeMarkdown";
import type { ContentAccess } from "#src/modules/assets/index";
import { listPositionOf, type NotePage, type NoteRecord } from "#src/modules/notes/domain/repository/NotesRepository";

/** HTML rendered by the server from `content`; raw HTML and script links never get through. */
const contentHtmlDto = z.string();

/**
 * View for those who may change the note: game master and editors, and its author. `version` and
 * the audit fields belong to the note, `assetVersion` to its asset; changes send both back.
 */
export const ResponseNoteFullSchema = baseEntityResponseDto
  .extend(
    NoteBaseSchema.pick({
      assetId: true,
      campaignId: true,
      name: true,
      summary: true,
      status: true,
      category: true,
      visibility: true,
      visibleTo: true,
      pinned: true,
      authorId: true,
      contentFormat: true,
      content: true,
      gmNotes: true,
      sortOrder: true,
      tagIds: true,
    }).shape,
  )
  .extend({
    view: z.literal("FULL"),
    assetVersion: z.number().int().positive(),
    contentHtml: contentHtmlDto,
  });

/** `merged` lists fields whose newer value from somebody else was kept instead of the sent one. */
export const ResponseUpdateNoteSchema = ResponseNoteFullSchema.extend({
  merged: z.array(z.string()),
});

/**
 * View for players, also the content of a share. Strict, so nothing else can leave the server: no
 * GM notes, audit data, tags or links.
 */
export const ResponseNotePlayerSchema = NoteBaseSchema.pick({
  id: true,
  assetId: true,
  name: true,
  summary: true,
  category: true,
  pinned: true,
  authorId: true,
  contentFormat: true,
  content: true,
}).extend({
  updatedAt: isoDateTimeDto,
  view: z.literal("PLAYER"),
  contentHtml: contentHtmlDto,
});

export const ResponseNoteSchema = z.discriminatedUnion("view", [
  ResponseNoteFullSchema,
  ResponseNotePlayerSchema,
]);

/** List entry for GMs and editors: everything to sort and pick a note, but no text. */
export const ResponseNoteListItemFullSchema = ResponseNoteFullSchema.omit({
  content: true,
  contentHtml: true,
  gmNotes: true,
});

/** List entry for players; the text comes with the detail view. */
export const ResponseNoteListItemPlayerSchema = ResponseNotePlayerSchema.omit({
  content: true,
  contentHtml: true,
});

export const ResponseNoteListSchema = standardListResponseDto(
  z.discriminatedUnion("view", [ResponseNoteListItemFullSchema, ResponseNoteListItemPlayerSchema]),
);

export type ResponseNoteFullDto = z.infer<typeof ResponseNoteFullSchema>;
export type ResponseUpdateNoteDto = z.infer<typeof ResponseUpdateNoteSchema>;
export type ResponseNotePlayerDto = z.infer<typeof ResponseNotePlayerSchema>;
export type ResponseNoteDto = z.infer<typeof ResponseNoteSchema>;
export type ResponseNoteListItemFullDto = z.infer<typeof ResponseNoteListItemFullSchema>;
export type ResponseNoteListItemPlayerDto = z.infer<typeof ResponseNoteListItemPlayerSchema>;
export type ResponseNoteListDto = z.infer<typeof ResponseNoteListSchema>;

/**
 * The view of a note for its reader: the full view for those who may change it (game master and
 * editors; a player for their own notes, without the GM notes), the player view for everybody else.
 */
export function toNoteResponseFor(access: NoteReader, record: NoteRecord): ResponseNoteDto {
  if (access.isFullView) return toNoteFullResponse(record);
  if (access.isOwnAuthored(record.asset)) return { ...toNoteFullResponse(record), gmNotes: null };
  return toNotePlayerResponse(record);
}

export function toNoteListItemFor(access: NoteReader, record: NoteRecord): ResponseNoteListDto["data"][number] {
  return access.isFullView || access.isOwnAuthored(record.asset)
    ? toNoteListItemFullResponse(record)
    : toNoteListItemPlayerResponse(record);
}

/** What the views ask of the access session. */
type NoteReader = Pick<ContentAccess, "isFullView" | "isOwnAuthored">;

export function toNoteFullResponse({ note, asset, tagIds }: NoteRecord): ResponseNoteFullDto {
  return {
    view: "FULL",
    id: note.id,
    version: note.version,
    createdAt: note.createdAt.toISOString(),
    updatedAt: note.updatedAt.toISOString(),
    deletedAt: note.deletedAt?.toISOString() ?? null,
    createdBy: note.createdBy,
    updatedBy: note.updatedBy,
    assetId: note.assetId,
    assetVersion: asset.version,
    campaignId: note.campaignId,
    name: asset.title,
    summary: asset.summary,
    status: asset.status,
    category: note.category,
    visibility: note.visibility,
    visibleTo: [...note.visibleTo],
    pinned: note.pinned,
    authorId: note.createdBy,
    contentFormat: note.contentFormat,
    content: note.content,
    contentHtml: renderSafeMarkdown(note.contentFormat, note.content),
    gmNotes: note.gmNotes,
    sortOrder: note.sortOrder,
    tagIds: [...tagIds].sort(),
  };
}

export function toNoteListItemFullResponse(record: NoteRecord): ResponseNoteListItemFullDto {
  const { note, asset, tagIds } = record;

  return {
    view: "FULL",
    id: note.id,
    version: note.version,
    createdAt: note.createdAt.toISOString(),
    updatedAt: note.updatedAt.toISOString(),
    deletedAt: note.deletedAt?.toISOString() ?? null,
    createdBy: note.createdBy,
    updatedBy: note.updatedBy,
    assetId: note.assetId,
    assetVersion: asset.version,
    campaignId: note.campaignId,
    name: asset.title,
    summary: asset.summary,
    status: asset.status,
    category: note.category,
    visibility: note.visibility,
    visibleTo: [...note.visibleTo],
    pinned: note.pinned,
    authorId: note.createdBy,
    contentFormat: note.contentFormat,
    sortOrder: note.sortOrder,
    tagIds: [...tagIds].sort(),
  };
}

export function toNoteListItemPlayerResponse({
  note,
  asset,
}: Omit<NoteRecord, "tagIds">): ResponseNoteListItemPlayerDto {
  return {
    view: "PLAYER",
    id: note.id,
    assetId: note.assetId,
    name: asset.title,
    summary: asset.summary,
    category: note.category,
    pinned: note.pinned,
    authorId: note.createdBy,
    updatedAt: note.updatedAt.toISOString(),
    contentFormat: note.contentFormat,
  };
}

export function toNotePlayerResponse({ note, asset }: Omit<NoteRecord, "tagIds">): ResponseNotePlayerDto {
  return {
    view: "PLAYER",
    id: note.id,
    assetId: note.assetId,
    name: asset.title,
    summary: asset.summary,
    category: note.category,
    pinned: note.pinned,
    authorId: note.createdBy,
    updatedAt: note.updatedAt.toISOString(),
    contentFormat: note.contentFormat,
    content: note.content,
    contentHtml: renderSafeMarkdown(note.contentFormat, note.content),
  };
}

export function toNoteListResponse(params: {
  page: NotePage;
  data: ResponseNoteListDto["data"];
  limit: number;
}): ResponseNoteListDto {
  const last = params.page.items.at(-1);

  return createStandardListResponse({
    data: params.data,
    limit: params.limit,
    nextCursor:
      params.page.hasMore && last
        ? encodePaginationCursor({ sortValue: listPositionOf(last.note), id: last.note.id })
        : null,
  });
}
