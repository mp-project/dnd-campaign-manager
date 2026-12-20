import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService, ContentAccess } from "#src/modules/assets/index";
import type { RequestFactionsQueryDto } from "#src/modules/factions/domain/dto/RequestFactionDto";
import {
  type FactionNamed,
  type ResponseFactionListDto,
  toFactionListItemFull,
  toFactionListItemPlayer,
} from "#src/modules/factions/domain/dto/ResponseFactionDto";
import type { FactionsService } from "#src/modules/factions/service/FactionsService";

/** The factions the viewer reads, by name: all of the campaign for GMs and editors, the shared active ones for players. */
export class ListFactionsUseCase {
  constructor(
    private readonly service: FactionsService,
    private readonly assets: PublicService<AssetsService>,
  ) {}

  async execute(context: RequestContext, input: { campaignId: string; query: RequestFactionsQueryDto }): Promise<ResponseFactionListDto> {
    return this.listFor(await this.assets.access(context, input.campaignId), input);
  }

  /** The same list for a viewer whose access is resolved already. */
  async listFor(access: ContentAccess, input: { campaignId: string; query: RequestFactionsQueryDto }): Promise<ResponseFactionListDto> {
    const { rows, memberships } = await this.service.list(access, { campaignId: input.campaignId, ...input.query });
    const named = await this.service.namedOf(rows, access);
    const toItem = access.isFullView ? toFactionListItemFull : toFactionListItemPlayer;

    return {
      data: rows.map((row) =>
        toItem(row, named.get(row.faction.id) as FactionNamed, memberships.get(row.asset.id) ?? null),
      ),
    };
  }
}
