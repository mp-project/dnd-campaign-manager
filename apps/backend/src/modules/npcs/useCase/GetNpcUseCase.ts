import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/index";
import {
  type NpcNamed,
  type ResponseNpcDto,
  toNpcFullResponse,
  toNpcPlayerResponse,
} from "#src/modules/npcs/domain/dto/ResponseNpcDto";
import type { NpcsService } from "#src/modules/npcs/service/NpcsService";

/** The full view for GMs, editors and administrators (with the stat block); players the player view of a shared person. */
export class GetNpcUseCase {
  constructor(
    private readonly service: NpcsService,
    private readonly assets: PublicService<AssetsService>,
  ) {}

  async execute(context: RequestContext, input: { campaignId: string; npcId: string }): Promise<ResponseNpcDto> {
    const access = await this.assets.access(context, input.campaignId);
    const found = await this.service.requireReadableNpc(access, input);
    const [named, relationships] = await Promise.all([
      this.service.namedOf([found], access),
      this.service.relationshipsOf(found, access),
    ]);
    const own = named.get(found.npc.id) as NpcNamed;

    return access.isFullView
      ? toNpcFullResponse(found, own, relationships, await this.service.statBlockOf(found))
      : toNpcPlayerResponse(found, own, relationships);
  }
}
