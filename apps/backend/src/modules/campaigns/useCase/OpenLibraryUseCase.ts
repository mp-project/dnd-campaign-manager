import { ConflictError } from "#core/error/http/index";
import type { RequestContext } from "#core/http/requestContext";
import type { ResponseLibraryDto } from "#src/modules/campaigns/domain/dto/LibraryDto";
import type { CampaignsService } from "#src/modules/campaigns/service/CampaignsService";
import type { CreateCampaignUseCase } from "#src/modules/campaigns/useCase/CreateCampaignUseCase";

const LIBRARY_NAME = "Bibliothek";

/**
 * The actor's library, set up on first use: a container of kind `LIBRARY` owned by the actor,
 * without official content, whose default ruleset is the newest active one.
 */
export class OpenLibraryUseCase {
  constructor(
    private readonly campaignsService: CampaignsService,
    private readonly createCampaign: Pick<CreateCampaignUseCase, "execute">,
  ) {}

  async execute(context: RequestContext): Promise<{ library: ResponseLibraryDto; created: boolean }> {
    const actorId = await this.campaignsService.requireActorId(context);
    const existing = await this.campaignsService.findLibraryOf(actorId);

    if (existing) return { library: existing, created: false };

    const rulesetId = await this.campaignsService.defaultLibraryRulesetId();

    if (!rulesetId) {
      throw new ConflictError("No active ruleset to start a library with", { reason: "noRuleset" });
    }

    try {
      await this.createCampaign.execute(context, {
        name: LIBRARY_NAME,
        description: null,
        rulesetId,
        officialContent: false,
        kind: "LIBRARY",
      });
    } catch (error) {
      // Opened twice at once: the unique index let one of them through, which is the answer.
      const raced = await this.campaignsService.findLibraryOf(actorId);
      if (raced) return { library: raced, created: false };
      throw error;
    }

    const library = await this.campaignsService.findLibraryOf(actorId);
    if (!library) throw new Error("Library missing after it was created");

    return { library, created: true };
  }
}
