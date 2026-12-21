import { authorized, type Authorization } from "#core/history/authorization";
import { MutationUseCase } from "#core/history/MutationUseCase";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import {
  type ResponseSessionFullDto,
  toSessionFullResponse,
} from "#src/modules/sessions/domain/dto/ResponseSessionDto";
import type { InviteSessionDto } from "#src/modules/sessions/domain/dto/UpdateSessionDto";
import { SESSION_ACTIONS } from "#src/modules/sessions/history/TrackedSession";
import type { SessionPath, SessionsService } from "#src/modules/sessions/service/SessionsService";

type InviteInput = SessionPath & { command: InviteSessionDto };

/** Sends the invitation of a draft: the participants are told (letters, push, mail) and may answer. What people were told isn't undone. */
export class InviteSessionUseCase extends MutationUseCase<InviteInput, ResponseSessionFullDto> {
  protected readonly action = SESSION_ACTIONS.invite;
  protected override readonly revertible = false;

  constructor(
    history: HistoryPort,
    private readonly service: SessionsService,
  ) {
    super(history);
  }

  // The route lets only game master and editors of the campaign in.
  protected async authorize(): Promise<Authorization> {
    return authorized();
  }

  protected async perform(scope: ActionScope, context: RequestContext, input: InviteInput) {
    const found = await this.service.requireCampaignSession(scope.tx, input);

    await this.service.invite(scope, found, input.command, new Date());

    const record = await this.service.requireSession(scope.tx, found.session.id);

    return toSessionFullResponse(record, await this.service.fullExtrasOf(record, context.actorId ?? null, scope.tx));
  }
}
