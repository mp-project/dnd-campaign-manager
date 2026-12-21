import type { RequestContext } from "#core/http/requestContext";
import type { OfficialService } from "#src/modules/official/service/OfficialService";

/**
 * Deletes a ruleset no campaign or global content names (409 `rulesetInUse` otherwise), and its
 * workbench with it: what was kept there only served that ruleset.
 */
export class DeleteOfficialRulesetUseCase {
  constructor(private readonly official: OfficialService) {}

  async execute(context: RequestContext, rulesetId: string): Promise<void> {
    this.official.assertAdministrator(context);
    const workbench = await this.official.workbenchOf(rulesetId);

    await this.official.rulesets.writes.delete(context, rulesetId);
    // After the ruleset: a refused deletion leaves the workbench as it was.
    if (workbench) await this.official.campaigns.discard.execute(context, { campaignId: workbench.id, confirmName: workbench.name });
  }
}
