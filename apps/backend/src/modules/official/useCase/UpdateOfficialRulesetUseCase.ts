import type { RequestContext } from "#core/http/requestContext";
import type { OfficialService } from "#src/modules/official/service/OfficialService";

/** Changes a ruleset (administrators): name, status, progressions … with `expectedVersion`. */
export class UpdateOfficialRulesetUseCase {
  constructor(private readonly official: OfficialService) {}

  execute(context: RequestContext, rulesetId: string, command: unknown) {
    this.official.assertAdministrator(context);

    return this.official.rulesets.writes.update(context, rulesetId, command);
  }
}
