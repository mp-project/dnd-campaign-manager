import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/index";
import {
  type MonsterView,
  type ResponseMonsterDto,
  toMonsterFullResponse,
  toMonsterPlayerResponse,
} from "#src/modules/monsters/domain/dto/ResponseMonsterDto";
import type { MonstersService } from "#src/modules/monsters/service/MonstersService";

/** The full view for GMs, editors and administrators; players the player view of a shared monster. */
export class GetMonsterUseCase {
  constructor(
    private readonly service: MonstersService,
    private readonly assets: PublicService<AssetsService>,
  ) {}

  async execute(context: RequestContext, input: { campaignId: string; monsterId: string }): Promise<ResponseMonsterDto> {
    const access = await this.assets.access(context, input.campaignId);
    const found = await this.service.requireReadableMonster(access, input);
    const [view] = (await this.service.viewsOf([found])) as [MonsterView];

    return access.isFullView ? toMonsterFullResponse(view) : toMonsterPlayerResponse(view);
  }
}
