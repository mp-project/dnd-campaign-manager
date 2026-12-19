import { z } from "zod";

import { contentLanguageQueryDto } from "#core/content/language";
import { paginationDto, uuidDto } from "#core/http/dto";
import { CLASS_MAX_LEVEL } from "#src/modules/classes/index";
import { SubclassBaseSchema } from "#src/modules/subclasses/domain/dto/BaseSubclassDto";

export const RequestCampaignSubclassesParamsSchema = z.strictObject({
  campaignId: uuidDto,
});

export const RequestCampaignSubclassParamsSchema = RequestCampaignSubclassesParamsSchema.extend({
  subclassId: uuidDto,
});

export const RequestCatalogClassSubclassesParamsSchema = RequestCampaignSubclassesParamsSchema.extend({
  classId: uuidDto,
});

const listFilterShape = SubclassBaseSchema.pick({ classId: true, status: true })
  .partial()
  .extend({ search: z.string().trim().min(1).max(200).optional(), language: contentLanguageQueryDto }).shape;

/** `status` only applies to GMs and editors; players always get active subclasses they may see. */
export const RequestCampaignSubclassesQuerySchema = z
  .strictObject(listFilterShape)
  .extend(paginationDto.shape);

/** The subclasses the campaign may choose; `assetId` finds the one of a search hit or mention. */
export const RequestCatalogSubclassesQuerySchema = z
  .strictObject(SubclassBaseSchema.pick({ classId: true }).partial().shape)
  .extend({ assetId: uuidDto.optional(), search: listFilterShape.search, language: listFilterShape.language })
  .extend(paginationDto.shape);

/**
 * Whether a class assignment of a character may take the subclass: the class of the assignment,
 * its level and the subclass it already has, if any. Nothing is stored; the actor progression
 * stores the choice on the assignment.
 */
export const RequestSubclassSelectionCheckSchema = z.strictObject({
  classId: uuidDto,
  classLevel: z.number().int().min(1).max(CLASS_MAX_LEVEL),
  currentSubclassId: uuidDto.nullable().default(null),
});

export type RequestCampaignSubclassesQueryDto = z.infer<typeof RequestCampaignSubclassesQuerySchema>;
export type RequestCatalogSubclassesQueryDto = z.infer<typeof RequestCatalogSubclassesQuerySchema>;
export type RequestSubclassSelectionCheckDto = z.infer<typeof RequestSubclassSelectionCheckSchema>;
