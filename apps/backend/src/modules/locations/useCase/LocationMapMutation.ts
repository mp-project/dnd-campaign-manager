import type { PublicService } from "#core/app/publicService";
import type { AppDatabase } from "#core/db/pool";
import { authorized, type Authorization } from "#core/history/authorization";
import { MutationUseCase } from "#core/history/MutationUseCase";
import type { HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/index";
import type { LocationMapService } from "#src/modules/locations/service/LocationMapService";
import type { LocationsService } from "#src/modules/locations/service/LocationsService";

/** Moving places on the maps and marking their pictures: GMs, editors and administrators. */
export abstract class LocationMapMutation<
  Input extends { campaignId: string },
  Output,
  Prepared = void,
> extends MutationUseCase<Input, Output, Prepared> {
  constructor(
    history: HistoryPort,
    protected readonly map: LocationMapService,
    protected readonly locations: LocationsService,
    protected readonly assets: PublicService<AssetsService>,
  ) {
    super(history);
  }

  protected async authorize(context: RequestContext, input: Input, db: AppDatabase): Promise<Authorization> {
    await this.assets.assertCanWrite(context, "EDIT", input.campaignId, db);

    return authorized();
  }
}
