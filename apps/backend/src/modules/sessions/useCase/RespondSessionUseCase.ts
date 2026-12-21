import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import { LOG_EVENTS } from "#core/log/catalog/index";
import { logEvent } from "#core/log/events/index";
import type { RealtimeBroker } from "#core/realtime/index";
import type { AssetsService } from "#src/modules/assets/index";
import {
  type ResponseSessionAnswerDto,
  toSessionAnswer,
} from "#src/modules/sessions/domain/dto/ResponseSessionDto";
import type { RespondSessionDto } from "#src/modules/sessions/domain/dto/UpdateSessionDto";
import type { SessionPath, SessionsService } from "#src/modules/sessions/service/SessionsService";

/**
 * The participant answers the invitation (yes, maybe, no) until the session starts. Answers have no
 * history; the change is logged and every member's open app reloads the session.
 */
export class RespondSessionUseCase {
  constructor(
    private readonly service: SessionsService,
    private readonly assets: PublicService<AssetsService>,
    private readonly realtime: RealtimeBroker,
  ) {}

  async execute(context: RequestContext, input: SessionPath & { command: RespondSessionDto }): Promise<ResponseSessionAnswerDto> {
    const access = await this.assets.access(context, input.campaignId);
    const row = await this.service.transactionManager.inTransaction((tx) =>
      this.service.respond(tx, access, input, input.command, new Date()),
    );

    logEvent(
      LOG_EVENTS.session.responded,
      { id: row.sessionId, response: row.response },
      { campaignId: row.campaignId },
    );
    this.realtime.invalidate(
      { kind: "campaignMembers", campaignId: row.campaignId },
      { resource: "sessions", campaignId: row.campaignId },
    );

    return toSessionAnswer(row);
  }
}
