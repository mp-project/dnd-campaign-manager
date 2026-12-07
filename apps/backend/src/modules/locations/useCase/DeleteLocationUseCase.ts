import type { AppDatabase } from "#core/db/pool";
import type { HistoryPort } from "#core/history/types";
import { ArchiveContentUseCase, type ContentWriter } from "#src/modules/assets/index";
import type { ResponseLocationFullDto } from "#src/modules/locations/domain/dto/ResponseLocationDto";
import { LOCATION_ACTIONS } from "#src/modules/locations/history/TrackedLocation";
import type { LocationContent, LocationsService } from "#src/modules/locations/service/LocationsService";

/** Archives the place; it can be restored. Fails while places inside it are active. */
export class DeleteLocationUseCase extends ArchiveContentUseCase<LocationContent, ResponseLocationFullDto> {
  protected readonly action = LOCATION_ACTIONS.delete;
  protected readonly toResponse: (record: LocationContent["record"], context: unknown, db: AppDatabase) => Promise<ResponseLocationFullDto>;

  constructor(history: HistoryPort, writer: ContentWriter<LocationContent>, service: LocationsService) {
    super(history, writer);
    this.toResponse = (record, _context, db) => service.toFullResponse(record, db);
  }
}
