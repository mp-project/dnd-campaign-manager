import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import { LOG_EVENTS } from "#core/log/catalog/index";
import { logEvent } from "#core/log/events/index";
import type { RealtimeBroker } from "#core/realtime/index";
import type { AssetsService } from "#src/modules/assets/index";
import type { ChroniclePath, ChronicleService } from "#src/modules/chronicle/service/ChronicleService";

/** Deletes an entry for good; logged, every chronicle reloads. */
export class DeleteChronicleEntryUseCase {
  constructor(
    private readonly service: ChronicleService,
    private readonly assets: PublicService<AssetsService>,
    private readonly realtime: RealtimeBroker,
  ) {}

  async execute(context: RequestContext, input: ChroniclePath & { expectedVersion: number }): Promise<void> {
    const access = await this.assets.access(context, input.campaignId);
    const row = await this.service.delete(access, input, input.expectedVersion);

    logEvent(LOG_EVENTS.chronicle.entryDeleted, { id: row.id }, { campaignId: row.campaignId });
    this.realtime.invalidate(
      { kind: "campaignMembers", campaignId: row.campaignId },
      { resource: "chronicle", campaignId: row.campaignId },
    );
  }
}
