import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/index";
import type { RequestLocationsQueryDto } from "#src/modules/locations/domain/dto/RequestLocationDto";
import {
  type ResponseLocationListDto,
  toLocationListItemFull,
  toLocationListItemPlayer,
} from "#src/modules/locations/domain/dto/ResponseLocationDto";
import type { LocationsService } from "#src/modules/locations/service/LocationsService";

/**
 * The places the viewer reads, by name: all of the campaign for GMs and editors (archived ones on
 * request), the shared active ones for players, each hanging below the nearest place they read.
 */
export class ListLocationsUseCase {
  constructor(
    private readonly service: LocationsService,
    private readonly assets: PublicService<AssetsService>,
  ) {}

  async execute(
    context: RequestContext,
    input: { campaignId: string; query: RequestLocationsQueryDto },
  ): Promise<ResponseLocationListDto> {
    const access = await this.assets.access(context, input.campaignId);
    const rows = await this.service.list(access, {
      campaignId: input.campaignId,
      archived: input.query.archived,
      assetId: input.query.assetId,
    });

    if (access.isFullView) {
      return { data: rows.map(toLocationListItemFull) };
    }

    // The tree of everything the player reads, even when only one place is asked for.
    const readable = input.query.assetId
      ? await this.service.list(access, { campaignId: input.campaignId })
      : rows;
    const parents = await this.service.readableParents(
      input.campaignId,
      new Set(readable.map((row) => row.location.id)),
    );

    return { data: rows.map((row) => toLocationListItemPlayer(row, parents.get(row.location.id) ?? null)) };
  }
}
