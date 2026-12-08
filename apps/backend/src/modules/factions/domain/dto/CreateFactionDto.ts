import { z } from "zod";

import { AssetEditableStatusSchema } from "#src/modules/assets/index";
import { FactionBaseSchema } from "#src/modules/factions/domain/dto/BaseFactionDto";

/** Asset and faction are created in one action; members, relationships, links and pictures follow through the link and media routes. */
export const CreateFactionSchema = FactionBaseSchema.pick({ name: true }).extend({
  summary: FactionBaseSchema.shape.summary.optional(),
  status: AssetEditableStatusSchema.default("ACTIVE"),
  type: FactionBaseSchema.shape.type,
  state: FactionBaseSchema.shape.state.default("ACTIVE"),
  seatLocationAssetId: FactionBaseSchema.shape.seatLocationAssetId.optional(),
  approxMembers: FactionBaseSchema.shape.approxMembers.optional(),
  epithet: FactionBaseSchema.shape.epithet.optional(),
  emblem: FactionBaseSchema.shape.emblem.optional(),
  motto: FactionBaseSchema.shape.motto.optional(),
  goals: FactionBaseSchema.shape.goals.default(""),
  description: FactionBaseSchema.shape.description.default(""),
  gmNotes: FactionBaseSchema.shape.gmNotes.optional(),
  secret: FactionBaseSchema.shape.secret.optional(),
});

export type CreateFactionDto = z.infer<typeof CreateFactionSchema>;
