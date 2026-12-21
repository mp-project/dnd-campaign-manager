import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService, ContentAccess } from "#src/modules/assets/index";
import type { RequestQuestsQueryDto } from "#src/modules/quests/domain/dto/RequestQuestDto";
import {
  type QuestNamed,
  type ResponseQuestListDto,
  toQuestListItemFull,
  toQuestListItemPlayer,
} from "#src/modules/quests/domain/dto/ResponseQuestDto";
import type { QuestsService } from "#src/modules/quests/service/QuestsService";

/** The quests the viewer reads, by name: all of the campaign for GMs and editors, the shared active ones for players. */
export class ListQuestsUseCase {
  constructor(
    private readonly service: QuestsService,
    private readonly assets: PublicService<AssetsService>,
  ) {}

  async execute(context: RequestContext, input: { campaignId: string; query: RequestQuestsQueryDto }): Promise<ResponseQuestListDto> {
    return this.listFor(await this.assets.access(context, input.campaignId), input);
  }

  /** The same list for a viewer whose access is resolved already. */
  async listFor(access: ContentAccess, input: { campaignId: string; query: RequestQuestsQueryDto }): Promise<ResponseQuestListDto> {
    const rows = await this.service.list(access, { campaignId: input.campaignId, ...input.query });
    const named = await this.service.namedOf(rows, access);
    const toItem = access.isFullView ? toQuestListItemFull : toQuestListItemPlayer;

    return { data: rows.map((row) => toItem(row, named.get(row.quest.id) as QuestNamed)) };
  }
}
