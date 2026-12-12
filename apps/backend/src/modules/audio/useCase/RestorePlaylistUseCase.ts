import type { AppDatabase } from "#core/db/pool";
import type { HistoryPort } from "#core/history/types";
import { RestoreContentUseCase, type ContentWriter } from "#src/modules/assets/index";
import type { ResponsePlaylistDto } from "#src/modules/audio/domain/dto/ResponsePlaylistDto";
import { PLAYLIST_ACTIONS } from "#src/modules/audio/history/TrackedAudio";
import type { AudioService, PlaylistContent } from "#src/modules/audio/service/AudioService";

/** Brings an archived playlist back. */
export class RestorePlaylistUseCase extends RestoreContentUseCase<PlaylistContent, ResponsePlaylistDto> {
  protected readonly action = PLAYLIST_ACTIONS.restore;
  protected readonly toResponse: (record: PlaylistContent["record"], context: unknown, db: AppDatabase) => Promise<ResponsePlaylistDto>;

  constructor(history: HistoryPort, writer: ContentWriter<PlaylistContent>, service: AudioService) {
    super(history, writer);
    this.toResponse = (record, _context, db) => service.toPlaylistResponse(record, db);
  }
}
