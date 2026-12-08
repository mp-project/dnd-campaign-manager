import type { AppDatabase } from "#core/db/pool";
import type { HistoryPort } from "#core/history/types";
import { CreateContentUseCase, type ContentWriter } from "#src/modules/assets/index";
import type { ResponseMonsterFullDto } from "#src/modules/monsters/domain/dto/ResponseMonsterDto";
import { MONSTER_ACTIONS } from "#src/modules/monsters/history/TrackedMonster";
import type { MonsterContent, MonstersService } from "#src/modules/monsters/service/MonstersService";

/** Creates a monster with its asset in one action. */
export class CreateMonsterUseCase extends CreateContentUseCase<MonsterContent, ResponseMonsterFullDto> {
  protected readonly action = MONSTER_ACTIONS.create;
  protected readonly toResponse: (record: MonsterContent["record"], context: unknown, db: AppDatabase) => Promise<ResponseMonsterFullDto>;

  constructor(history: HistoryPort, writer: ContentWriter<MonsterContent>, service: MonstersService) {
    super(history, writer);
    this.toResponse = (record, _context, db) => service.toFullResponse(record, db);
  }
}
