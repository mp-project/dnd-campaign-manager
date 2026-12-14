import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/index";
import type { RequestSessionsQueryDto } from "#src/modules/sessions/domain/dto/RequestSessionDto";
import {
  type ResponseSessionListDto,
  type SessionExtras,
  toSessionListItemFull,
  toSessionListItemPlayer,
} from "#src/modules/sessions/domain/dto/ResponseSessionDto";
import type { SessionsService } from "#src/modules/sessions/service/SessionsService";

/** The sessions the viewer reads, newest start first: all for game master and editors, invited ones for players. */
export class ListSessionsUseCase {
  constructor(
    private readonly service: SessionsService,
    private readonly assets: PublicService<AssetsService>,
  ) {}

  async execute(
    context: RequestContext,
    input: { campaignId: string; query: RequestSessionsQueryDto },
  ): Promise<ResponseSessionListDto> {
    const access = await this.assets.access(context, input.campaignId);
    const full = access.isFullView;
    const rows = await this.service.list(access, { campaignId: input.campaignId, ...input.query });
    const extras = await this.service.extrasOf(rows, { actorId: access.viewer.actorId, full });
    const toItem = full ? toSessionListItemFull : toSessionListItemPlayer;

    return { data: rows.map((row) => toItem(row, extras.get(row.session.id) as SessionExtras)) };
  }
}
