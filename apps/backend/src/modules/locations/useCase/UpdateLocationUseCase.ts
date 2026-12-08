import type { AppDatabase } from "#core/db/pool";
import type { HistoryPort } from "#core/history/types";
import { UpdateContentUseCase, type ContentWriter } from "#src/modules/assets/index";
import type { ResponseLocationFullDto } from "#src/modules/locations/domain/dto/ResponseLocationDto";
import { LOCATION_ACTIONS } from "#src/modules/locations/history/TrackedLocation";
import type { LocationContent, LocationsService } from "#src/modules/locations/service/LocationsService";

/** Changes the place and its asset fields; `merged` names the fields that kept a newer value. */
export class UpdateLocationUseCase extends UpdateContentUseCase<LocationContent, ResponseLocationFullDto> {
  protected readonly action = LOCATION_ACTIONS.update;
  protected readonly toResponse: (record: LocationContent["record"], context: unknown, db: AppDatabase) => Promise<ResponseLocationFullDto>;

  constructor(history: HistoryPort, writer: ContentWriter<LocationContent>, service: LocationsService) {
    super(history, writer);
    this.toResponse = (record, _context, db) => service.toFullResponse(record, db);
  }
}
