import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/index";
import type { RequestStorylinesQueryDto } from "#src/modules/storylines/domain/dto/RequestStorylineDto";
import { type ResponseStorylineListDto, toStorylineListItem } from "#src/modules/storylines/domain/dto/ResponseStorylineDto";
import type { StorylinesService } from "#src/modules/storylines/service/StorylinesService";

/** Every storyline of the campaign with its scenes, by name, for the tree. */
export class ListStorylinesUseCase {
  constructor(
    private readonly service: StorylinesService,
    private readonly assets: PublicService<AssetsService>,
  ) {}

  async execute(context: RequestContext, input: { campaignId: string; query: RequestStorylinesQueryDto }): Promise<ResponseStorylineListDto> {
    const access = await this.assets.access(context, input.campaignId);
    const rows = await this.service.listStorylines(access, { campaignId: input.campaignId, ...input.query });
    const sections = await this.service.sectionsOf(rows.map((row) => row.storyline.id));

    return { data: rows.map((row) => toStorylineListItem(row, sections.get(row.storyline.id) ?? [])) };
  }
}
