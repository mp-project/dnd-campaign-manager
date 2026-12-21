import type { RequestContext } from "#core/http/requestContext";
import type { ResponseOfficialChangesDto } from "#src/modules/official/domain/dto/OfficialDto";
import type { OfficialService } from "#src/modules/official/service/OfficialService";

/** What the next official version of a ruleset would bring, compared with the newest one. */
export class GetOfficialChangesUseCase {
  constructor(private readonly official: OfficialService) {}

  async execute(context: RequestContext, rulesetId: string): Promise<ResponseOfficialChangesDto> {
    this.official.assertAdministrator(context);
    await this.official.rulesets.service.getById(context, rulesetId);
    const changes = await this.official.updates.pendingChanges(rulesetId);

    return {
      ...changes,
      since: changes.since ? { ...changes.since, readyAt: changes.since.readyAt?.toISOString() ?? null } : null,
    };
  }
}
