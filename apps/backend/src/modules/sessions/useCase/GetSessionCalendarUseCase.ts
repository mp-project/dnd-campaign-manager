import type { PublicService } from "#core/app/publicService";
import { NotFoundError } from "#core/error/http/index";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/index";
import type { CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import { sessionCalendar, sessionCalendarFileName } from "#src/modules/sessions/domain/SessionCalendar";
import { sessionAppUrl } from "#src/modules/sessions/domain/SessionLinks";
import type { SessionPath, SessionsService } from "#src/modules/sessions/service/SessionsService";

/**
 * The session as calendar file for everybody who reads it (`.ics`). The description is the
 * announcement for the players, never the agenda, so the file says nothing a player may not read.
 */
export class GetSessionCalendarUseCase {
  constructor(
    private readonly service: SessionsService,
    private readonly assets: PublicService<AssetsService>,
    private readonly campaigns: CampaignsModuleDependencies["service"],
    private readonly frontendOrigin: string,
  ) {}

  async execute(context: RequestContext, input: SessionPath): Promise<{ body: string; fileName: string }> {
    const access = await this.assets.access(context, input.campaignId);
    const { session, asset } = await this.service.requireReadableSession(access, input);
    const campaign = await this.campaigns.messageFactsOf(input.campaignId);

    if (!campaign) {
      throw new NotFoundError("Session not found");
    }

    const body = sessionCalendar({
      sessionId: session.id,
      version: session.version,
      number: session.number,
      name: asset.title,
      campaignName: campaign.name,
      startsAt: session.startsAt,
      endsAt: session.endsAt,
      mode: session.mode,
      place: session.place,
      description: session.announcement,
      url: sessionAppUrl({
        frontendOrigin: this.frontendOrigin,
        campaignId: input.campaignId,
        campaignSlug: campaign.slug,
        sessionId: session.id,
        area: access.isFullView ? "campaign" : "player",
      }),
      cancelled: session.state === "CANCELLED",
      now: new Date(),
    });

    return { body, fileName: sessionCalendarFileName(session.number) };
  }
}
