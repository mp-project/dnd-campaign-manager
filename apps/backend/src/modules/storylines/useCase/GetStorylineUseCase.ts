import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/index";
import type { ResponseStorylineDto } from "#src/modules/storylines/domain/dto/ResponseStorylineDto";
import type { StorylinesService } from "#src/modules/storylines/service/StorylinesService";

/** A storyline with its acts, connections and every scene. */
export class GetStorylineUseCase {
  constructor(
    private readonly service: StorylinesService,
    private readonly assets: PublicService<AssetsService>,
  ) {}

  async execute(context: RequestContext, input: { campaignId: string; storylineId: string }): Promise<ResponseStorylineDto> {
    const access = await this.assets.access(context, input.campaignId);

    return this.service.toStorylineResponse(await this.service.requireReadableStoryline(access, input));
  }
}
