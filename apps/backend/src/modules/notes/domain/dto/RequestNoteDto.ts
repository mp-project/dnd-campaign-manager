import { z } from "zod";

import { booleanQueryDto, paginationDto, uuidDto } from "#core/http/dto";
import { NoteBaseSchema } from "#src/modules/notes/domain/dto/BaseNoteDto";

export const RequestNotesParamsSchema = z.strictObject({
  campaignId: uuidDto,
});

export const RequestNoteItemParamsSchema = RequestNotesParamsSchema.extend({
  noteId: uuidDto,
});

/**
 * `status` applies to the notes the viewer may change (all for GMs and editors, own ones for
 * players); other notes players read are always active. `mine` lists only the viewer's own notes.
 */
export const RequestNotesQuerySchema = NoteBaseSchema.pick({ category: true, status: true, visibility: true })
  .partial()
  .extend({
    pinned: booleanQueryDto.optional(),
    mine: booleanQueryDto.optional(),
    tagId: uuidDto.optional(),
    /** The note of this asset (a search hit names the asset). */
    assetId: uuidDto.optional(),
    search: z.string().trim().min(1).max(200).optional(),
  })
  .extend(paginationDto.shape);

export type RequestNotesQueryDto = z.infer<typeof RequestNotesQuerySchema>;
