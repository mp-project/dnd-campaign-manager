import type { PublicService } from "#core/app/publicService";
import { MutationUseCase } from "#core/history/MutationUseCase";
import { authorized, type Authorization } from "#core/history/authorization";
import type { ActionScope, HistoryPort } from "#core/history/types";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService, ContentAccess } from "#src/modules/assets/index";
import type { GrantMilestoneDto, ResponseProgressChangeDto } from "#src/modules/characters/domain/dto/ProgressDto";
import { CHARACTER_ACTIONS } from "#src/modules/characters/history/TrackedCharacter";
import type { CharactersService } from "#src/modules/characters/service/CharactersService";

type GrantMilestoneInput = { campaignId: string; command: GrantMilestoneDto };

/** Game master and editors (the route's permission) advance the group's characters in one action, undone as one. */
export class GrantMilestoneUseCase extends MutationUseCase<GrantMilestoneInput, ResponseProgressChangeDto, ContentAccess> {
  protected readonly action = CHARACTER_ACTIONS.grantMilestone;

  constructor(
    history: HistoryPort,
    private readonly service: CharactersService,
    private readonly assets: PublicService<AssetsService>,
  ) {
    super(history);
  }

  protected override async prepare(context: RequestContext, input: GrantMilestoneInput): Promise<ContentAccess> {
    return this.assets.access(context, input.campaignId);
  }

  protected async authorize(): Promise<Authorization> {
    return authorized();
  }

  protected async perform(scope: ActionScope, _context: RequestContext, input: GrantMilestoneInput, access: ContentAccess) {
    return this.service.grantMilestone(scope, access, input.campaignId, input.command);
  }
}
