import type { RequestContext } from "#core/http/requestContext";
import type { OfficialService } from "#src/modules/official/service/OfficialService";

/** Creates a ruleset (administrators); its workbench is set up separately. */
export class CreateOfficialRulesetUseCase {
  constructor(private readonly official: OfficialService) {}

  execute(context: RequestContext, command: unknown) {
    this.official.assertAdministrator(context);

    return this.official.rulesets.writes.create(context, command);
  }
}
