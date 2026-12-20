import type { PublicService } from "#core/app/publicService";
import type { RequestContext } from "#core/http/requestContext";
import type { AssetsService } from "#src/modules/assets/index";
import type { CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import type { SessionWithAsset } from "#src/modules/sessions/domain/repository/SessionsRepository";
import type { ResponseMySessionsDto, UpcomingSessionDto } from "#src/modules/sessions/domain/dto/ResponseMySessionsDto";
import type { SessionsService } from "#src/modules/sessions/service/SessionsService";

const UPCOMING_LIMIT = 20;
/** A session not closed yet is still to be played until a day after its planned start (or its end, if later). */
const DUE_MS = 24 * 60 * 60 * 1000;

/**
 * The dashboard's sessions across the viewer's campaigns (active, not archived): those still to
 * come or running (game master and editors also their drafts), soonest first, and per campaign when it is
 * played next and was played last. Each campaign's sessions are read by its own rule, as its list
 * reads them.
 */
export class ListMySessionsUseCase {
  constructor(
    private readonly service: SessionsService,
    private readonly assets: PublicService<AssetsService>,
    private readonly campaigns: CampaignsModuleDependencies["service"],
  ) {}

  async execute(context: RequestContext, now: Date = new Date()): Promise<ResponseMySessionsDto> {
    const actorId = context.actorId;
    if (!actorId) return { upcoming: [], campaigns: [] };

    const upcoming: UpcomingSessionDto[] = [];
    const perCampaign: ResponseMySessionsDto["campaigns"] = [];

    for (const campaign of await this.campaigns.listMembershipsOf(actorId)) {
      const access = await this.assets.access(context, campaign.id);
      const rows = await this.service.list(access, { campaignId: campaign.id });
      const manages = access.isFullView;
      const coming = rows
        .filter(
          ({ session }) =>
            session.state === "RUNNING" ||
            ((session.state === "INVITED" || (manages && session.state === "DRAFT")) && dueUntil(session) >= now.getTime()),
        )
        .sort((a, b) => a.session.startsAt.getTime() - b.session.startsAt.getTime());
      const played = rows
        .flatMap(({ session }) => (session.state === "PLAYED" && session.playedAt ? [session.playedAt.getTime()] : []))
        .sort((a, b) => b - a);
      const invited = coming.find(({ session }) => session.state !== "DRAFT");
      const extras = await this.service.extrasOf(coming, { actorId, full: manages });

      perCampaign.push({
        campaignId: campaign.id,
        nextStartsAt: (invited ?? coming[0])?.session.startsAt.toISOString() ?? null,
        lastPlayedAt: played[0] !== undefined ? new Date(played[0]).toISOString() : null,
      });
      for (const row of coming) {
        upcoming.push(toUpcoming(row, campaign, manages, actorId, extras.get(row.session.id)?.answers ?? []));
      }
    }

    upcoming.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    return { upcoming: upcoming.slice(0, UPCOMING_LIMIT), campaigns: perCampaign };
  }
}

function dueUntil(session: SessionWithAsset["session"]): number {
  return Math.max(session.endsAt?.getTime() ?? 0, session.startsAt.getTime() + DUE_MS);
}

function toUpcoming(
  { session, asset }: SessionWithAsset,
  campaign: { id: string; slug: string; name: string },
  manages: boolean,
  actorId: string,
  answers: ReadonlyArray<{ userId: string; response: "YES" | "MAYBE" | "NO" }>,
): UpcomingSessionDto {
  const participants = new Set(session.participantIds);
  const given = answers.filter((answer) => participants.has(answer.userId));
  const count = (response: "YES" | "MAYBE" | "NO") => given.filter((answer) => answer.response === response).length;

  return {
    campaign: { id: campaign.id, slug: campaign.slug, name: campaign.name },
    id: session.id,
    assetId: asset.id,
    name: asset.title,
    number: session.number,
    state: session.state as "DRAFT" | "INVITED" | "RUNNING",
    startsAt: session.startsAt.toISOString(),
    endsAt: session.endsAt?.toISOString() ?? null,
    mode: session.mode,
    place: session.place,
    replyBy: session.replyBy?.toISOString() ?? null,
    manages,
    isParticipant: participants.has(actorId),
    ownResponse: answers.find((answer) => answer.userId === actorId)?.response ?? null,
    answers: { yes: count("YES"), maybe: count("MAYBE"), no: count("NO"), open: participants.size - given.length },
  };
}
