import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/index";
import {
  type ResponseSessionDto,
  type SessionExtras,
  toSessionFullResponse,
  toSessionPlayerResponse,
} from "#src/modules/sessions/domain/dto/ResponseSessionDto";
import type { SessionPath, SessionsService } from "#src/modules/sessions/service/SessionsService";

/** The full view for game master, editors and administrators; invited players the player view. */
export class GetSessionUseCase {
  constructor(
    private readonly service: SessionsService,
    private readonly assets: PublicService<AssetsService>,
  ) {}

  async execute(context: RequestContext, input: SessionPath): Promise<ResponseSessionDto> {
    const access = await this.assets.access(context, input.campaignId);
    const found = await this.service.requireReadableSession(access, input);
    const full = access.isFullView;
    const extras = (await this.service.extrasOf([found], { actorId: access.viewer.actorId, full })).get(
      found.session.id,
    ) as SessionExtras;

    return full ? toSessionFullResponse(found, extras) : toSessionPlayerResponse(found, extras);
  }
}
