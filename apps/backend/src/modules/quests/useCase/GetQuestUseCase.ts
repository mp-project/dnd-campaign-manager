import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/index";
import {
  type QuestNamed,
  type ResponseQuestDto,
  toQuestFullResponse,
  toQuestPlayerResponse,
} from "#src/modules/quests/domain/dto/ResponseQuestDto";
import type { QuestsService } from "#src/modules/quests/service/QuestsService";

/** The full view for GMs, editors and administrators; players the player view of a shared quest. */
export class GetQuestUseCase {
  constructor(
    private readonly service: QuestsService,
    private readonly assets: PublicService<AssetsService>,
  ) {}

  async execute(context: RequestContext, input: { campaignId: string; questId: string }): Promise<ResponseQuestDto> {
    const access = await this.assets.access(context, input.campaignId);
    const found = await this.service.requireReadableQuest(access, input);
    const named = (await this.service.namedOf([found], access)).get(found.quest.id) as QuestNamed;

    return access.isFullView ? toQuestFullResponse(found, named) : toQuestPlayerResponse(found, named);
  }
}
