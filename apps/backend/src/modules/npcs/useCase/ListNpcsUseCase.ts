import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/index";
import type { RequestNpcsQueryDto } from "#src/modules/npcs/domain/dto/RequestNpcDto";
import {
  type NpcNamed,
  type ResponseNpcListDto,
  toNpcListItemFull,
  toNpcListItemPlayer,
} from "#src/modules/npcs/domain/dto/ResponseNpcDto";
import type { NpcsService } from "#src/modules/npcs/service/NpcsService";

/** The persons the viewer reads, by name: all of the campaign for GMs and editors, the shared active ones for players. */
export class ListNpcsUseCase {
  constructor(
    private readonly service: NpcsService,
    private readonly assets: PublicService<AssetsService>,
  ) {}

  async execute(
    context: RequestContext,
    input: { campaignId: string; query: RequestNpcsQueryDto },
  ): Promise<ResponseNpcListDto> {
    const access = await this.assets.access(context, input.campaignId);
    const rows = await this.service.list(access, { campaignId: input.campaignId, ...input.query });
    const named = await this.service.namedOf(rows, access);

    if (!access.isFullView) {
      return { data: rows.map((row) => toNpcListItemPlayer(row, named.get(row.npc.id) as NpcNamed)) };
    }

    const statBlocks = await this.service.statBlocksOf(rows);

    return {
      data: rows.map((row) => toNpcListItemFull(row, named.get(row.npc.id) as NpcNamed, statBlocks.has(row.asset.id))),
    };
  }
}
