import type { AppDatabase } from "#core/db/pool";
import type { HistoryPort } from "#core/history/types";
import { CreateContentUseCase, type ContentWriter } from "#src/modules/assets/index";
import type { ResponseSoundDto } from "#src/modules/audio/domain/dto/ResponseSoundDto";
import { SOUND_ACTIONS } from "#src/modules/audio/history/TrackedAudio";
import type { AudioService, SoundContent } from "#src/modules/audio/service/AudioService";

/** Creates a sound with its asset in one action. */
export class CreateSoundUseCase extends CreateContentUseCase<SoundContent, ResponseSoundDto> {
  protected readonly action = SOUND_ACTIONS.create;
  protected readonly toResponse: (record: SoundContent["record"], context: unknown, db: AppDatabase) => Promise<ResponseSoundDto>;

  constructor(history: HistoryPort, writer: ContentWriter<SoundContent>, service: AudioService) {
    super(history, writer);
    this.toResponse = (record, _context, db) => service.toSoundResponse(record, db);
  }
}
