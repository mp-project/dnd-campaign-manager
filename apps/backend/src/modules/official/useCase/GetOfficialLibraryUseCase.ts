import type { RequestContext } from "#core/http/requestContext";
import type { OfficialLibraryDto } from "#src/modules/official/domain/dto/OfficialDto";
import type { OfficialService } from "#src/modules/official/service/OfficialService";

/** The official library, null until it is set up. */
export class GetOfficialLibraryUseCase {
  constructor(private readonly official: OfficialService) {}

  async execute(context: RequestContext): Promise<{ library: OfficialLibraryDto | null }> {
    this.official.assertAdministrator(context);

    return { library: await this.official.library() };
  }
}
