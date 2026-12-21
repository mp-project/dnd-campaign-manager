import type { AppDatabase } from "#core/db/pool";
import type { HistoryPort } from "#core/history/types";
import { UpdateContentUseCase, type ContentWriter } from "#src/modules/assets/index";
import type { ResponsePlaylistDto } from "#src/modules/audio/domain/dto/ResponsePlaylistDto";
import { PLAYLIST_ACTIONS } from "#src/modules/audio/history/TrackedAudio";
import type { AudioService, PlaylistContent } from "#src/modules/audio/service/AudioService";

/** Changes the playlist and its asset fields; `merged` names the fields that kept a newer value. */
export class UpdatePlaylistUseCase extends UpdateContentUseCase<PlaylistContent, ResponsePlaylistDto> {
  protected readonly action = PLAYLIST_ACTIONS.update;
  protected readonly toResponse: (record: PlaylistContent["record"], context: unknown, db: AppDatabase) => Promise<ResponsePlaylistDto>;

  constructor(history: HistoryPort, writer: ContentWriter<PlaylistContent>, service: AudioService) {
    super(history, writer);
    this.toResponse = (record, _context, db) => service.toPlaylistResponse(record, db);
  }
}
