import { z } from "zod";

import { CreateAssetLinkSchema } from "#src/modules/asset-links/index";
import { AssetEditableStatusSchema } from "#src/modules/assets/index";
import { NoteBaseSchema } from "#src/modules/notes/domain/dto/BaseNoteDto";

/**
 * Asset, note, tags and links are created in one transaction. Links start at the new note; they
 * are changed later through the asset-links routes.
 */
export const CreateNoteSchema = NoteBaseSchema.pick({
  name: true,
  content: true,
}).extend({
  category: NoteBaseSchema.shape.category.default("NOTE"),
  /** Without it: private for players, for the game master's eyes for game master and editors. */
  visibility: NoteBaseSchema.shape.visibility.optional(),
  visibleTo: NoteBaseSchema.shape.visibleTo.optional(),
  pinned: NoteBaseSchema.shape.pinned.optional(),
  summary: NoteBaseSchema.shape.summary.optional(),
  status: AssetEditableStatusSchema.default("ACTIVE"),
  contentFormat: NoteBaseSchema.shape.contentFormat.default("MARKDOWN"),
  gmNotes: NoteBaseSchema.shape.gmNotes.optional(),
  sortOrder: NoteBaseSchema.shape.sortOrder.optional(),
  tagIds: NoteBaseSchema.shape.tagIds.optional(),
  relatedLinks: z.array(CreateAssetLinkSchema).max(50).optional(),
});

export type CreateNoteDto = z.infer<typeof CreateNoteSchema>;
