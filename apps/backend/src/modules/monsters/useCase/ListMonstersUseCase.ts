import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/index";
import type { RequestMonstersQueryDto } from "#src/modules/monsters/domain/dto/RequestMonsterDto";
import {
  type ResponseMonsterListDto,
  toMonsterListItemFull,
  toMonsterListItemPlayer,
} from "#src/modules/monsters/domain/dto/ResponseMonsterDto";
import type { MonstersService } from "#src/modules/monsters/service/MonstersService";

/** The monsters the viewer reads, by name: all of the campaign for GMs and editors, the shared active ones for players. */
export class ListMonstersUseCase {
  constructor(
    private readonly service: MonstersService,
    private readonly assets: PublicService<AssetsService>,
  ) {}

  async execute(
    context: RequestContext,
    input: { campaignId: string; query: RequestMonstersQueryDto },
  ): Promise<ResponseMonsterListDto> {
    const access = await this.assets.access(context, input.campaignId);
    const rows = await this.service.list(access, { campaignId: input.campaignId, ...input.query });
    const toItem = access.isFullView ? toMonsterListItemFull : toMonsterListItemPlayer;

    return { data: (await this.service.viewsOf(rows)).map(toItem) };
  }
}
