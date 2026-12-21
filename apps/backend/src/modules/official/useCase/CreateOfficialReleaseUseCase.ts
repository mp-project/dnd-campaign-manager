import type { RequestContext } from "#core/http/requestContext";
import type { CreateOfficialReleaseDto, OfficialReleaseDto } from "#src/modules/official/domain/dto/OfficialDto";
import type { OfficialService } from "#src/modules/official/service/OfficialService";

/**
 * Releases the next official version of a ruleset from its workbench (without one, the global
 * content kept from before): frozen as a file, offered to campaigns holding an older one, taken by
 * new campaigns. 409 `labelTaken`, `noOfficialContent`.
 */
export class CreateOfficialReleaseUseCase {
  constructor(private readonly official: OfficialService) {}

  async execute(context: RequestContext, rulesetId: string, input: CreateOfficialReleaseDto): Promise<OfficialReleaseDto> {
    const actorId = this.official.assertAdministrator(context);
    const row = await this.official.updates.release({ rulesetId, label: input.label, note: input.note, actorId });

    return (await this.official.releases(rulesetId)).find((release) => release.id === row.id) as OfficialReleaseDto;
  }
}
