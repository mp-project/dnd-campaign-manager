import type { PublicService } from "#core/app/publicService";
import { createStandardListResponse } from "#core/http/listResponse";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/index";
import type { RequestChronicleQueryDto } from "#src/modules/chronicle/domain/dto/RequestChronicleEntryDto";
import {
  type ResponseChronicleListDto,
  toChronicleEntryResponse,
} from "#src/modules/chronicle/domain/dto/ResponseChronicleEntryDto";
import type { ChronicleService } from "#src/modules/chronicle/service/ChronicleService";

/** A page of the chronicle, newest first; players get the entries shown to them. */
export class ListChronicleUseCase {
  constructor(
    private readonly service: ChronicleService,
    private readonly assets: PublicService<AssetsService>,
  ) {}

  async execute(
    context: RequestContext,
    input: { campaignId: string; query: RequestChronicleQueryDto },
  ): Promise<ResponseChronicleListDto> {
    const access = await this.assets.access(context, input.campaignId);
    const { rows, nextCursor } = await this.service.list(access, input.campaignId, input.query);

    return createStandardListResponse({
      data: rows.map((row) => toChronicleEntryResponse(row, { full: access.isFullView })),
      limit: input.query.limit,
      nextCursor,
    });
  }
}
