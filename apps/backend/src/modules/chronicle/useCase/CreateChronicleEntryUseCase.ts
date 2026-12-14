import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import { LOG_EVENTS } from "#core/log/catalog/index";
import { logEvent } from "#core/log/events/index";
import type { RealtimeBroker } from "#core/realtime/index";
import type { AssetsService } from "#src/modules/assets/index";
import type { CreateChronicleEntryDto } from "#src/modules/chronicle/domain/dto/CreateChronicleEntryDto";
import {
  type ResponseChronicleEntryDto,
  toChronicleEntryResponse,
} from "#src/modules/chronicle/domain/dto/ResponseChronicleEntryDto";
import type { ChronicleService } from "#src/modules/chronicle/service/ChronicleService";

/** Game master and editors write an entry; it is logged and every member's chronicle reloads. */
export class CreateChronicleEntryUseCase {
  constructor(
    private readonly service: ChronicleService,
    private readonly assets: PublicService<AssetsService>,
    private readonly realtime: RealtimeBroker,
  ) {}

  async execute(
    context: RequestContext,
    input: { campaignId: string; command: CreateChronicleEntryDto },
  ): Promise<ResponseChronicleEntryDto> {
    const access = await this.assets.access(context, input.campaignId);
    const row = await this.service.create(access, input.campaignId, input.command, new Date());

    logEvent(LOG_EVENTS.chronicle.entryCreated, { id: row.id, kind: row.kind }, { campaignId: row.campaignId });
    this.realtime.invalidate(
      { kind: "campaignMembers", campaignId: row.campaignId },
      { resource: "chronicle", campaignId: row.campaignId },
    );

    return toChronicleEntryResponse(row, { full: true });
  }
}
