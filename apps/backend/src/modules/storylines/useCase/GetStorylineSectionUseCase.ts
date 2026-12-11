import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/index";
import type { ResponseStorylineSectionDto } from "#src/modules/storylines/domain/dto/ResponseStorylineSectionDto";
import type { StorylinesService } from "#src/modules/storylines/service/StorylinesService";

/** A scene with its storyline, the connections from and to it and what it names. */
export class GetStorylineSectionUseCase {
  constructor(
    private readonly service: StorylinesService,
    private readonly assets: PublicService<AssetsService>,
  ) {}

  async execute(
    context: RequestContext,
    input: { campaignId: string; storylineId: string; sectionId: string },
  ): Promise<ResponseStorylineSectionDto> {
    const access = await this.assets.access(context, input.campaignId);

    return this.service.toSectionResponse(await this.service.requireReadableSection(access, input));
  }
}
