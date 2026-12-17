import { ConflictError } from "#core/error/http/index";
import type { RequestContext } from "#core/http/requestContext";
import type { OfficialLibraryDto } from "#src/modules/official/domain/dto/OfficialDto";
import type { OfficialService } from "#src/modules/official/service/OfficialService";

const LIBRARY_NAME = "Offizielle Bibliothek";

/**
 * Sets up the official library: the system account's library, where every administrator keeps
 * edition-free official content (story content; rule content naming the rulesets it fits) and
 * publishes it as official packages. Its ruleset is only the default of new rule content.
 */
export class SetUpOfficialLibraryUseCase {
  constructor(private readonly official: OfficialService) {}

  async execute(context: RequestContext): Promise<{ library: OfficialLibraryDto; created: boolean }> {
    this.official.assertAdministrator(context);

    const existing = await this.official.library();
    if (existing) return { library: existing, created: false };

    const rulesetId = await this.official.campaigns.service.defaultLibraryRulesetId();
    if (!rulesetId) throw new ConflictError("No active ruleset to start a library with", { reason: "noRuleset" });

    try {
      await this.official.campaigns.create.execute(context, {
        name: LIBRARY_NAME,
        description: null,
        rulesetId,
        ownerUserId: await this.official.users.service.systemAccountId(),
        officialContent: false,
        kind: "LIBRARY",
      });
    } catch (error) {
      // Set up twice at once: the unique index let one of them through, which is the answer.
      const raced = await this.official.library();
      if (raced) return { library: raced, created: false };
      throw error;
    }

    const library = await this.official.library();
    if (!library) throw new Error("The official library is missing after it was set up");
    return { library, created: true };
  }
}
