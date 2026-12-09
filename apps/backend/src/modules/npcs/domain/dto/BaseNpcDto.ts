import { z } from "zod";

import { isoDateTimeDto, uuidDto } from "#core/http/dto";
import { AssetBaseSchema } from "#src/modules/assets/index";
import {
  NPC_APPEARANCE_MAX_LENGTH,
  NPC_ATTITUDES,
  NPC_DESCRIPTION_MAX_LENGTH,
  NPC_EPITHET_MAX_LENGTH,
  NPC_GM_NOTES_MAX_LENGTH,
  NPC_LEVEL_MAX,
  NPC_LIFE_STATUSES,
  NPC_ROLE_LABEL_MAX_LENGTH,
  NPC_ROLES,
  NPC_SECRET_MAX_LENGTH,
  NPC_SPECIES_TEXT_MAX_LENGTH,
  NPC_VOICE_MAX_LENGTH,
} from "#src/modules/npcs/domain/entities/NpcsTable";

const optionalText = (max: number) => z.string().trim().min(1).max(max).nullable();

/**
 * All person fields with their validation rules, including the asset fields a person shows as its
 * own (`name` is the title of the asset). Request and response DTOs derive their fields from this
 * schema via `pick`.
 */
export const NpcBaseSchema = z.strictObject({
  id: uuidDto,
  assetId: uuidDto,
  campaignId: uuidDto,
  name: AssetBaseSchema.shape.title,
  summary: AssetBaseSchema.shape.summary,
  status: AssetBaseSchema.shape.status,
  role: z.enum(NPC_ROLES),
  /** The role in the game master's words, e.g. "Hafenmeisterin". */
  roleLabel: optionalText(NPC_ROLE_LABEL_MAX_LENGTH),
  attitude: z.enum(NPC_ATTITUDES),
  lifeStatus: z.enum(NPC_LIFE_STATUSES),
  /** A species asset (global or the campaign's); `speciesText` instead for anything else. */
  speciesAssetId: uuidDto.nullable(),
  speciesText: optionalText(NPC_SPECIES_TEXT_MAX_LENGTH),
  /** The asset of the place of the campaign where the person is staying. */
  locationAssetId: uuidDto.nullable(),
  epithet: optionalText(NPC_EPITHET_MAX_LENGTH),
  /** Plain text, shown to players. */
  appearance: optionalText(NPC_APPEARANCE_MAX_LENGTH),
  /** Plain text for GMs and editors. */
  voice: optionalText(NPC_VOICE_MAX_LENGTH),
  /** Markdown, shown to players; only the rendered `descriptionHtml` of a response is HTML. */
  description: z.string().max(NPC_DESCRIPTION_MAX_LENGTH),
  /** Raw text for GMs and editors, never rendered as HTML. */
  gmNotes: optionalText(NPC_GM_NOTES_MAX_LENGTH),
  /** Markdown players read once it is revealed. */
  secret: optionalText(NPC_SECRET_MAX_LENGTH),
  secretRevealedAt: isoDateTimeDto.nullable(),
  /** The level the stat block's proficiency bonus follows (null: level 1). */
  level: z.number().int().min(1).max(NPC_LEVEL_MAX).nullable(),
});
