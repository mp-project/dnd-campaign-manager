import type { RequestContext } from "#core/http/requestContext";
import type { ResponseOwnLibraryDto } from "#src/modules/campaigns/domain/dto/LibraryDto";
import type { CampaignsService } from "#src/modules/campaigns/service/CampaignsService";

/** The actor's library, or null before it was set up. */
export class GetOwnLibraryUseCase {
  constructor(private readonly campaignsService: CampaignsService) {}

  async execute(context: RequestContext): Promise<ResponseOwnLibraryDto> {
    const actorId = await this.campaignsService.requireActorId(context);

    return { library: await this.campaignsService.findLibraryOf(actorId) };
  }
}
