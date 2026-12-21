import type { RequestContext } from "#core/http/requestContext";
import type { OfficialRulesetDto } from "#src/modules/official/domain/dto/OfficialDto";
import type { OfficialService } from "#src/modules/official/service/OfficialService";

/** Every ruleset (archived ones too) with its workbench, if it has one. */
export class ListOfficialRulesetsUseCase {
  constructor(private readonly official: OfficialService) {}

  async execute(context: RequestContext): Promise<{ data: OfficialRulesetDto[] }> {
    this.official.assertAdministrator(context);

    const rulesets = await this.official.rulesets.service.listAll();
    const releases = await this.official.releases(null);
    const workbenches = new Map(
      (await this.official.campaigns.service.listWorkbenches()).map((workbench) => [workbench.rulesetId, workbench]),
    );

    const usages = new Map<string, { campaigns: number; content: number }>();

    // One after the other: a request holds one pool connection.
    for (const ruleset of rulesets) usages.set(ruleset.id, await this.official.rulesets.service.usageOf(this.official.db, ruleset.id));

    return {
      data: rulesets.map((ruleset) => {
        const workbench = workbenches.get(ruleset.id);
        const latest = releases.find((release) => release.status === "READY" && release.rulesetId === ruleset.id);
        return {
          ...ruleset,
          usage: usages.get(ruleset.id) ?? { campaigns: 0, content: 0 },
          workbench: workbench ? { campaignId: workbench.id, slug: workbench.slug, name: workbench.name } : null,
          latestRelease: latest ? { id: latest.id, label: latest.label, readyAt: latest.readyAt } : null,
        };
      }),
    };
  }
}
