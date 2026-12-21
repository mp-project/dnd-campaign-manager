import type { RequestContext } from "#core/http/requestContext";
import { LOG_EVENTS } from "#core/log/catalog/index";
import { logEvent } from "#core/log/events/index";
import type { RealtimeBroker } from "#core/realtime/index";
import type { ResponseStorylinePositionsDto } from "#src/modules/storylines/domain/dto/ResponseStorylineDto";
import type { SaveStorylinePositionsDto } from "#src/modules/storylines/domain/dto/SaveStorylinePositionsDto";
import type { StorylinesService } from "#src/modules/storylines/service/StorylinesService";

type SaveStorylinePositionsInput = { campaignId: string; storylineId: string; command: SaveStorylinePositionsDto };

/**
 * Stores where scenes lie on a canvas of the storyline. Layout has no history, so this write logs
 * its own event and tells the other game masters and editors after the commit.
 */
export class SaveStorylinePositionsUseCase {
  constructor(
    private readonly service: StorylinesService,
    private readonly realtime: RealtimeBroker,
  ) {}

  async execute(context: RequestContext, input: SaveStorylinePositionsInput): Promise<ResponseStorylinePositionsDto> {
    const positions = await this.service.transactionManager.inTransaction(async (tx) => {
      // The route lets only game master and editors in; this is the content's own write rule.
      await this.service.storylineWriter.assertCanWrite(context, input.campaignId, tx);

      return this.service.savePositions(tx, input);
    });

    logEvent(
      LOG_EVENTS.storyline.positionsSaved,
      { id: input.storylineId, view: input.command.view, count: input.command.positions.length },
      { campaignId: input.campaignId },
    );
    this.realtime.invalidate(
      { kind: "campaignEditors", campaignId: input.campaignId },
      { resource: "storylines", campaignId: input.campaignId },
    );

    return positions;
  }
}
