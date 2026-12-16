import type { RequestContext } from "#core/http/requestContext";
import type { ResponseContentUpdateListDto } from "#src/modules/import-export/domain/dto/ResponseContentUpdateDto";
import type { ContentUpdatesService } from "#src/modules/import-export/service/ContentUpdatesService";

/** What the campaign took over (official package, marketplace packages), each with a newer version when there is. */
export class ListContentUpdatesUseCase {
  constructor(private readonly service: ContentUpdatesService) {}

  async execute(_context: RequestContext, input: { campaignId: string }): Promise<ResponseContentUpdateListDto> {
    return { data: await this.service.list(input.campaignId) };
  }
}
