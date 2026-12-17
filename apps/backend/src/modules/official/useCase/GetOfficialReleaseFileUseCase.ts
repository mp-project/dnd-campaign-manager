import type { Readable } from "node:stream";

import type { RequestContext } from "#core/http/requestContext";
import type { OfficialService } from "#src/modules/official/service/OfficialService";

/** The file of a ready official version (an export's format). */
export class GetOfficialReleaseFileUseCase {
  constructor(private readonly official: OfficialService) {}

  execute(context: RequestContext, releaseId: string): Promise<{ stream: Readable; headers: Record<string, string> }> {
    this.official.assertAdministrator(context);

    return this.official.updates.releaseFile(releaseId);
  }
}
