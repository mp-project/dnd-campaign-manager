import type { AppDatabase } from "#core/db/pool";
import type { HistoryPort } from "#core/history/types";
import { ArchiveContentUseCase, type ContentWriter } from "#src/modules/assets/index";
import type { ResponseSoundDto } from "#src/modules/audio/domain/dto/ResponseSoundDto";
import { SOUND_ACTIONS } from "#src/modules/audio/history/TrackedAudio";
import type { AudioService, SoundContent } from "#src/modules/audio/service/AudioService";

/** Archives the sound; it can be restored. */
export class DeleteSoundUseCase extends ArchiveContentUseCase<SoundContent, ResponseSoundDto> {
  protected readonly action = SOUND_ACTIONS.delete;
  protected readonly toResponse: (record: SoundContent["record"], context: unknown, db: AppDatabase) => Promise<ResponseSoundDto>;

  constructor(history: HistoryPort, writer: ContentWriter<SoundContent>, service: AudioService) {
    super(history, writer);
    this.toResponse = (record, _context, db) => service.toSoundResponse(record, db);
  }
}
