import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService, ContentAccess } from "#src/modules/assets/index";
import type { RequestStorylineSectionsQueryDto } from "#src/modules/storylines/domain/dto/RequestStorylineSectionDto";
import {
  type ResponseStorylineSectionListDto,
  sectionParts,
  toStorylineSectionSummary,
} from "#src/modules/storylines/domain/dto/ResponseStorylineSectionDto";
import type { StorylinesService } from "#src/modules/storylines/service/StorylinesService";

/** Scenes of the campaign's storylines (a search hit, the scenes a place, person or encounter appears in). */
export class ListStorylineSectionsUseCase {
  constructor(
    private readonly service: StorylinesService,
    private readonly assets: PublicService<AssetsService>,
  ) {}

  async execute(context: RequestContext, input: { campaignId: string; query: RequestStorylineSectionsQueryDto }): Promise<ResponseStorylineSectionListDto> {
    return this.listFor(await this.assets.access(context, input.campaignId), input);
  }

  /** The same list for a viewer whose access is resolved already. */
  async listFor(access: ContentAccess, input: { campaignId: string; query: RequestStorylineSectionsQueryDto }): Promise<ResponseStorylineSectionListDto> {
    const rows = await this.service.listSections(access, { campaignId: input.campaignId, ...input.query });
    const storylines = await this.service.storylinesByIds(rows.map((row) => row.section.storylineId));
    const references = await this.service.referencesOf(rows);
    const named = new Map(references.map((reference) => [reference.assetId, reference]));

    return {
      data: rows.flatMap((row) => {
        const storyline = storylines.get(row.section.storylineId);

        if (!storyline) return [];

        const { steps } = sectionParts(row.section);
        const ids = [row.section.locationAssetId, ...steps.flatMap((step) => [step.locationAssetId, step.npcAssetId, step.encounterAssetId])];

        return [
          {
            ...toStorylineSectionSummary(row),
            storylineId: storyline.storyline.id,
            storylineName: storyline.asset.title,
            steps,
            references: [...new Set(ids)].flatMap((id) => {
              const reference = id ? named.get(id) : undefined;
              return reference ? [reference] : [];
            }),
          },
        ];
      }),
    };
  }
}
