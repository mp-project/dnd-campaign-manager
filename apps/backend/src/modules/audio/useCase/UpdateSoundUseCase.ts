import type { AppDatabase } from "#core/db/pool";
import type { HistoryPort } from "#core/history/types";
import { UpdateContentUseCase, type ContentWriter } from "#src/modules/assets/index";
import type { ResponseSoundDto } from "#src/modules/audio/domain/dto/ResponseSoundDto";
import { SOUND_ACTIONS } from "#src/modules/audio/history/TrackedAudio";
import type { AudioService, SoundContent } from "#src/modules/audio/service/AudioService";

/** Changes the sound and its asset fields; `merged` names the fields that kept a newer value. */
export class UpdateSoundUseCase extends UpdateContentUseCase<SoundContent, ResponseSoundDto> {
  protected readonly action = SOUND_ACTIONS.update;
  protected readonly toResponse: (record: SoundContent["record"], context: unknown, db: AppDatabase) => Promise<ResponseSoundDto>;

  constructor(history: HistoryPort, writer: ContentWriter<SoundContent>, service: AudioService) {
    super(history, writer);
    this.toResponse = (record, _context, db) => service.toSoundResponse(record, db);
  }
}
