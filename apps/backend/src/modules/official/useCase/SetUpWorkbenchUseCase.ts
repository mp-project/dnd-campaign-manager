import { ConflictError } from "#core/error/http/index";
import type { RequestContext } from "#core/http/requestContext";
import type { OfficialWorkbenchDto, SetUpWorkbenchDto } from "#src/modules/official/domain/dto/OfficialDto";
import type { OfficialService } from "#src/modules/official/service/OfficialService";

/**
 * Sets up a ruleset's workbench: a campaign of the system account that starts with the ruleset's
 * official package (its newest version, else the global content), so every copy remembers the
 * official content it came from and campaigns holding that content recognise it in later versions.
 */
export class SetUpWorkbenchUseCase {
  constructor(private readonly official: OfficialService) {}

  async execute(context: RequestContext, input: SetUpWorkbenchDto): Promise<OfficialWorkbenchDto> {
    this.official.assertAdministrator(context);

    const ruleset = await this.official.rulesets.service.getById(context, input.rulesetId);

    if (await this.official.workbenchOf(input.rulesetId)) {
      throw new ConflictError("The ruleset has a workbench already", { reason: "workbenchExists" });
    }

    const ownerUserId = await this.official.users.service.systemAccountId();
    const created = await this.official.campaigns.create.execute(context, {
      name: ruleset.ruleset.name,
      description: null,
      rulesetId: input.rulesetId,
      ownerUserId,
      officialContent: true,
      kind: "WORKBENCH",
    });

    return { campaignId: created.id, slug: created.slug, name: created.name };
  }
}
