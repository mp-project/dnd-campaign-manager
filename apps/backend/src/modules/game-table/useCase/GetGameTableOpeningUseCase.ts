import { NotFoundError } from "#core/error/http/index";
import type { RequestContext } from "#core/http/requestContext";
import type { CampaignStateModuleDependencies } from "#src/modules/campaign-state/index";
import type { ResponseGameTableOpeningDto } from "#src/modules/game-table/domain/dto/ResponseGameTableOpeningDto";
import type { GameTableService } from "#src/modules/game-table/service/GameTableService";
import type { SessionsModuleDependencies } from "#src/modules/sessions/index";
import type { StorylinesModuleDependencies } from "#src/modules/storylines/index";

type Parts = Pick<StorylinesModuleDependencies["useCases"], "getStoryline" | "getStorylineSection"> &
  SessionsModuleDependencies["useCases"] &
  CampaignStateModuleDependencies["useCases"];

/**
 * The game table with the session, scene, storyline and flags its first page needs, so opening it
 * takes one request. A part gone meanwhile is null: the table still opens.
 */
export class GetGameTableOpeningUseCase {
  constructor(
    private readonly service: GameTableService,
    private readonly parts: Parts,
  ) {}

  async execute(context: RequestContext, { campaignId }: { campaignId: string }): Promise<ResponseGameTableOpeningDto> {
    const table = await this.service.tableOf(campaignId);
    const { session, scene } = table;
    const flags = await this.parts.listFlags.execute(context, { campaignId });

    return {
      table,
      session: session && (await orNull(this.parts.getSession.execute(context, { campaignId, sessionId: session.id }))),
      section:
        session && scene && (await orNull(this.parts.getStorylineSection.execute(context, { campaignId, ...scenePath(scene) }))),
      storyline: session && scene && (await orNull(this.parts.getStoryline.execute(context, { campaignId, ...scenePath(scene) }))),
      flags: flags.data,
    };
  }
}

const scenePath = ({ storylineId, sectionId }: { storylineId: string; sectionId: string }) => ({ storylineId, sectionId });

function orNull<T>(part: Promise<T>): Promise<T | null> {
  return part.catch((error: unknown) => {
    if (error instanceof NotFoundError) return null;
    throw error;
  });
}
