import type { AppDatabase } from "#core/db/pool";
import type { HistoryPort } from "#core/history/types";
import { CreateContentUseCase, type ContentWriter } from "#src/modules/assets/index";
import type { ResponseLocationFullDto } from "#src/modules/locations/domain/dto/ResponseLocationDto";
import { LOCATION_ACTIONS } from "#src/modules/locations/history/TrackedLocation";
import type { LocationContent, LocationsService } from "#src/modules/locations/service/LocationsService";

/** Creates a place with its asset in one action. */
export class CreateLocationUseCase extends CreateContentUseCase<LocationContent, ResponseLocationFullDto> {
  protected readonly action = LOCATION_ACTIONS.create;
  protected readonly toResponse: (record: LocationContent["record"], context: unknown, db: AppDatabase) => Promise<ResponseLocationFullDto>;

  constructor(history: HistoryPort, writer: ContentWriter<LocationContent>, service: LocationsService) {
    super(history, writer);
    this.toResponse = (record, _context, db) => service.toFullResponse(record, db);
  }
}
