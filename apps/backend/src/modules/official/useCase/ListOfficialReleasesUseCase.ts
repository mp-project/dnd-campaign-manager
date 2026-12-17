import type { RequestContext } from "#core/http/requestContext";
import type { OfficialReleaseDto } from "#src/modules/official/domain/dto/OfficialDto";
import type { OfficialService } from "#src/modules/official/service/OfficialService";

/** The official versions of a ruleset, newest first. */
export class ListOfficialReleasesUseCase {
  constructor(private readonly official: OfficialService) {}

  async execute(context: RequestContext, rulesetId: string): Promise<{ data: OfficialReleaseDto[] }> {
    this.official.assertAdministrator(context);
    await this.official.rulesets.service.getById(context, rulesetId);

    return { data: await this.official.releases(rulesetId) };
  }
}
