import { z } from "zod";

import { isoDateTimeDto, uuidDto } from "#core/http/dto";
import { AssetBaseSchema } from "#src/modules/assets/index";
import {
  FACTION_APPROX_MEMBERS_MAX,
  FACTION_DESCRIPTION_MAX_LENGTH,
  FACTION_EMBLEM_MAX_LENGTH,
  FACTION_EPITHET_MAX_LENGTH,
  FACTION_GM_NOTES_MAX_LENGTH,
  FACTION_GOALS_MAX_LENGTH,
  FACTION_MOTTO_MAX_LENGTH,
  FACTION_SECRET_MAX_LENGTH,
  FACTION_STATES,
  FACTION_TYPES,
} from "#src/modules/factions/domain/entities/FactionsTable";

const optionalText = (max: number) => z.string().trim().min(1).max(max).nullable();

/**
 * All faction fields with their validation rules, including the asset fields a faction shows as its
 * own (`name` is the title of the asset). Request and response DTOs derive their fields from this
 * schema via `pick`.
 */
export const FactionBaseSchema = z.strictObject({
  id: uuidDto,
  assetId: uuidDto,
  campaignId: uuidDto,
  name: AssetBaseSchema.shape.title,
  summary: AssetBaseSchema.shape.summary,
  status: AssetBaseSchema.shape.status,
  type: z.enum(FACTION_TYPES),
  /** How the faction stands in the game world; `status` is about the content. */
  state: z.enum(FACTION_STATES),
  /** The asset of the place of the campaign where the faction has its seat. */
  seatLocationAssetId: uuidDto.nullable(),
  /** The game master's estimate of the members; the known ones are the members list. */
  approxMembers: z.number().int().min(0).max(FACTION_APPROX_MEMBERS_MAX).nullable(),
  epithet: optionalText(FACTION_EPITHET_MAX_LENGTH),
  /** Plain text: coat of arms or sign, shown to players. */
  emblem: optionalText(FACTION_EMBLEM_MAX_LENGTH),
  /** Plain text, shown to players. */
  motto: optionalText(FACTION_MOTTO_MAX_LENGTH),
  /** Markdown, shown to players; only the rendered `goalsHtml` of a response is HTML. */
  goals: z.string().max(FACTION_GOALS_MAX_LENGTH),
  /** Markdown, shown to players; only the rendered `descriptionHtml` of a response is HTML. */
  description: z.string().max(FACTION_DESCRIPTION_MAX_LENGTH),
  /** Raw text for GMs and editors, never rendered as HTML. */
  gmNotes: optionalText(FACTION_GM_NOTES_MAX_LENGTH),
  /** Markdown players read once it is revealed. */
  secret: optionalText(FACTION_SECRET_MAX_LENGTH),
  secretRevealedAt: isoDateTimeDto.nullable(),
});
