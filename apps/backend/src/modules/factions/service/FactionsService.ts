import type { PublicService } from "#core/app/publicService";
import type { CampaignAccessPort } from "#core/campaign/campaignAccess";
import { editRoutePrefix } from "#core/content/editRoutes";
import { campaignRoleOf } from "#core/content/viewer";
import type { AppDatabase, TransactionManager } from "#core/db/pool";
import { ConflictError, NotFoundError } from "#core/error/http/index";
import { withBaseGroup } from "#core/history/baseGroup";
import { CHRONICLED_EVENTS, chronicledEvent } from "#core/chronicle/events";
import type { ActionScope } from "#core/history/types";
import type { AssetLinkRow, AssetLinksService } from "#src/modules/asset-links/index";
import {
  assetContentWriter,
  type AssetRow,
  type AssetsService,
  type ContentAccess,
  type ContentWriter,
  slugify,
} from "#src/modules/assets/index";
import type { CreateFactionDto } from "#src/modules/factions/domain/dto/CreateFactionDto";
import {
  type FactionMemberDto,
  type FactionMembershipDto,
  type FactionNamed,
  type FactionRefDto,
  type FactionRelationshipDto,
  type ResponseFactionFullDto,
  type ResponseFactionPlayerDto,
  toFactionFullResponse,
  toFactionPlayerResponse,
} from "#src/modules/factions/domain/dto/ResponseFactionDto";
import type { UpdateFactionDto } from "#src/modules/factions/domain/dto/UpdateFactionDto";
import {
  FACTION_MEMBER_ROLES,
  FACTION_RELATIONSHIP_KINDS,
} from "#src/modules/factions/domain/entities/FactionsTable";
import type {
  FactionsRepository,
  FactionWithAsset,
} from "#src/modules/factions/domain/repository/FactionsRepository";
import { createTrackedFaction, type TrackedFaction } from "#src/modules/factions/history/TrackedFaction";
import { FACTION_RELATIONSHIP, MEMBER_OF } from "#src/modules/factions/service/factionRelations";

const NOT_FOUND = "Faction not found";

/** Fields of the asset that factions show as their own, by their name in the DTOs. */
const ASSET_FIELDS = { name: "title", summary: "summary", status: "status" } as const;
const ASSET_FIELD_NAMES: Record<string, string> = { title: "name" };
const ROW_FIELD_NAMES: Record<string, string> = { secretRevealedAt: "secretRevealed" };

/** Which content a reader may see named; `null` for the full view, where everything is named. */
type Readable = ((asset: AssetRow) => boolean) | null;

type LinkWithOther = { link: AssetLinkRow; other: AssetRow };

/** The types of factions for the shared write use cases (`CreateContentUseCase` …). */
export type FactionContent = {
  path: { campaignId: string; factionId: string };
  found: FactionWithAsset;
  record: FactionWithAsset;
  create: CreateFactionDto;
  update: UpdateFactionDto;
};

/**
 * The factions of a campaign, each an asset of type `FACTION` (`STORY` content: players learn of a
 * faction through a content share). The asset holds name, summary and status, the faction row its
 * kind, state, seat and texts. Members and leaders are `MEMBER_OF` links of persons, relationships
 * between factions `FACTION_RELATIONSHIP` links (the same both ways, stored once).
 */
export class FactionsService {
  public readonly trackedFaction: TrackedFaction;
  /** Loading and writing for the shared write use cases. */
  public readonly writer: ContentWriter<FactionContent>;

  constructor(
    public readonly db: AppDatabase,
    public readonly transactionManager: TransactionManager,
    public readonly repository: FactionsRepository,
    public readonly assets: PublicService<AssetsService>,
    private readonly links: PublicService<AssetLinksService>,
    campaignAccess: CampaignAccessPort,
  ) {
    this.trackedFaction = createTrackedFaction({
      resolveRole: async (campaignId, actorId, tx) =>
        campaignRoleOf(await campaignAccess.findCampaignRole(campaignId, actorId, tx)),
      assertChangeable: async (row, tx) => {
        const asset = await assets.requireAsset(tx, row.assetId);

        if (asset.status === "ARCHIVED") {
          throw new ConflictError("Archived factions cannot be modified", { assetId: asset.id });
        }
      },
    });
    this.writer = assetContentWriter<FactionContent>(assets, {
      requireForWrite: (db, path) => this.requireCampaignFaction(db, path),
      create: (scope, owner, command) => this.createFaction(scope, owner, command),
      update: (scope, change) => this.updateFaction(scope, change),
      reload: (db, found) => this.requireFaction(db, found.faction.id),
    });
  }

  // ---------------------------------------------------------------------------
  // Reading
  // ---------------------------------------------------------------------------

  async requireFaction(db: AppDatabase, factionId: string): Promise<FactionWithAsset> {
    const found = await this.repository.findById(db, factionId);

    if (!found) {
      throw new NotFoundError(NOT_FOUND);
    }

    return found;
  }

  /** A faction of the campaign; those of other campaigns are 404. */
  async requireCampaignFaction(
    db: AppDatabase,
    path: { campaignId: string; factionId: string },
  ): Promise<FactionWithAsset> {
    const found = await this.requireFaction(db, path.factionId);

    if (found.faction.campaignId !== path.campaignId) {
      throw new NotFoundError(NOT_FOUND);
    }

    return found;
  }

  /** A faction of the campaign the viewer reads: all for the full view, shared active ones for players. */
  async requireReadableFaction(
    access: ContentAccess,
    path: { campaignId: string; factionId: string },
    db: AppDatabase = this.db,
  ): Promise<FactionWithAsset> {
    const found = await this.requireCampaignFaction(db, path);

    await access.require("MANAGE", found.asset, NOT_FOUND, db);

    return found;
  }

  /**
   * The factions the viewer reads (`archived`: the archived ones instead), by name. With
   * `memberAssetId` only those the person belongs to, each with the person's membership.
   */
  async list(
    access: ContentAccess,
    input: {
      campaignId: string;
      archived?: boolean | undefined;
      assetId?: string | undefined;
      memberAssetId?: string | undefined;
    },
    db: AppDatabase = this.db,
  ): Promise<{ rows: FactionWithAsset[]; memberships: Map<string, FactionMembershipDto> }> {
    const memberships = new Map<string, FactionMembershipDto>();

    if (input.memberAssetId) {
      // Asking about a person the reader doesn't read would tell where it belongs: nowhere, for them.
      if (!access.isFullView) {
        const [person] = (await this.assets.findMany([input.memberAssetId], db)).values();

        if (!person || !(await access.allows("READ", person, db))) return { rows: [], memberships };
      }

      const links = await this.links.linksOfRelation(
        { campaignId: input.campaignId, assetId: input.memberAssetId, relationType: MEMBER_OF.type },
        db,
      );

      for (const { link } of links) {
        const role = memberRoleOf(link);

        if (link.sourceAssetId === input.memberAssetId && role) {
          memberships.set(link.targetAssetId, { linkId: link.id, role });
        }
      }
    }

    const assetIds = input.assetId
      ? [input.assetId].filter((id) => !input.memberAssetId || memberships.has(id))
      : input.memberAssetId
        ? [...memberships.keys()]
        : undefined;
    const rows = await this.repository.list(db, {
      campaignId: input.campaignId,
      assetIds,
      where: access.listWhere("MANAGE", { status: input.archived ? "ARCHIVED" : undefined }, db),
    });

    return { rows, memberships };
  }

  /** Seat, members and relationships of each faction (by faction id), named only where the reader reads them. */
  /** The seat (a place's asset) of each faction asset that has one. */
  async seatsOf(assetIds: readonly string[], db: AppDatabase = this.db): Promise<Map<string, string>> {
    const found = await this.repository.findByAssetIds(db, assetIds);

    return new Map(
      [...found].flatMap(([assetId, { faction }]) => (faction.seatLocationAssetId ? [[assetId, faction.seatLocationAssetId] as const] : [])),
    );
  }

  async namedOf(
    rows: readonly FactionWithAsset[],
    access: ContentAccess,
    db: AppDatabase = this.db,
  ): Promise<Map<string, FactionNamed>> {
    const loaded = await this.loadNamed(rows, db);

    return this.toNamed(rows, loaded, await this.readableOf(access, loaded.candidates, db));
  }

  /**
   * The full view of a faction, for the answers of writes (only GMs, editors and administrators
   * write): everything is named, in the action's transaction.
   */
  async toFullResponse(found: FactionWithAsset, db: AppDatabase): Promise<ResponseFactionFullDto> {
    const loaded = await this.loadNamed([found], db);

    return toFactionFullResponse(found, this.toNamed([found], loaded, null).get(found.faction.id) as FactionNamed);
  }

  /**
   * The player view of a faction, for shares and the editors' preview of them
   * (`ContentPlayerView.load`). Places, persons and other factions are named only when every
   * reader was given them.
   */
  async loadPlayerView(
    input: { campaignId: string; assetId: string; readerIds: readonly string[] },
    db: AppDatabase,
  ): Promise<ResponseFactionPlayerDto | null> {
    const found = (await this.repository.findByAssetIds(db, [input.assetId])).get(input.assetId);

    if (!found || found.faction.campaignId !== input.campaignId) {
      return null;
    }

    const visible = await this.visibleToAll(input.campaignId, input.readerIds, db);
    const readable = (asset: AssetRow) =>
      asset.status === "ACTIVE" && (asset.campaignId === null || visible.has(asset.id));
    const loaded = await this.loadNamed([found], db);

    return toFactionPlayerResponse(
      found,
      this.toNamed([found], loaded, readable).get(found.faction.id) as FactionNamed,
    );
  }

  /** Edit routes for asset-links, for all factions of one request in one query. */
  async findEditRoutes(
    input: { campaignId: string | null; assetIds: readonly string[] },
    db: AppDatabase,
  ): Promise<Map<string, string>> {
    if (input.campaignId === null) {
      return new Map();
    }

    const ids = await this.repository.findIdsByAssetIds(db, input.assetIds);

    return new Map(
      [...ids].map(([assetId, id]) => [assetId, `${editRoutePrefix(input.campaignId)}/factions/${id}`]),
    );
  }

  private async loadNamed(rows: readonly FactionWithAsset[], db: AppDatabase) {
    const campaignId = rows[0]?.faction.campaignId;

    if (!campaignId) {
      return { seats: new Map<string, AssetRow>(), members: new Map(), relationships: new Map(), candidates: [] };
    }

    const assetIds = rows.map(({ asset }) => asset.id);
    const [seats, members, relationships] = await Promise.all([
      this.assets.findMany(
        rows.flatMap(({ faction }) => (faction.seatLocationAssetId ? [faction.seatLocationAssetId] : [])),
        db,
      ),
      this.links.linksOfRelationAmong({ campaignId, assetIds, relationType: MEMBER_OF.type }, db),
      this.links.linksOfRelationAmong({ campaignId, assetIds, relationType: FACTION_RELATIONSHIP.type }, db),
    ]);
    const candidates = [
      ...seats.values(),
      ...[...members.values(), ...relationships.values()].flat().map(({ other }) => other),
    ];

    return { seats, members, relationships, candidates };
  }

  private async readableOf(access: ContentAccess, candidates: readonly AssetRow[], db: AppDatabase): Promise<Readable> {
    if (access.isFullView) {
      return null;
    }

    const readable = await access.readableIds("READ", candidates, db);

    return (asset) => readable.has(asset.id);
  }

  private toNamed(
    rows: readonly FactionWithAsset[],
    loaded: {
      seats: ReadonlyMap<string, AssetRow>;
      members: ReadonlyMap<string, LinkWithOther[]>;
      relationships: ReadonlyMap<string, LinkWithOther[]>;
    },
    readable: Readable,
  ): Map<string, FactionNamed> {
    const shown = (asset: AssetRow) => readable === null || readable(asset);
    const refOf = (asset: AssetRow): FactionRefDto => ({ assetId: asset.id, name: asset.title });

    return new Map(
      rows.map(({ faction, asset }) => {
        const seat = faction.seatLocationAssetId ? loaded.seats.get(faction.seatLocationAssetId) : undefined;
        const members = (loaded.members.get(asset.id) ?? []).flatMap(({ link, other }): FactionMemberDto[] => {
          const role = memberRoleOf(link);

          // Members are the sources of links to the faction.
          return role && link.targetAssetId === asset.id && shown(other)
            ? [{ linkId: link.id, role, person: refOf(other) }]
            : [];
        });
        const relationships = (loaded.relationships.get(asset.id) ?? []).flatMap(
          ({ link, other }): FactionRelationshipDto[] => {
            const kind = FACTION_RELATIONSHIP_KINDS.find(
              (item) => item === (link.metadata as { kind?: unknown }).kind,
            );

            return kind && shown(other)
              ? [
                  {
                    linkId: link.id,
                    direction: link.sourceAssetId === asset.id ? "OUT" : "IN",
                    kind,
                    faction: refOf(other),
                  },
                ]
              : [];
          },
        );

        members.sort(
          (a, b) =>
            Number(b.role === "LEADER") - Number(a.role === "LEADER") ||
            a.person.name.localeCompare(b.person.name),
        );
        relationships.sort((a, b) => a.faction.name.localeCompare(b.faction.name));

        return [
          faction.id,
          { seat: seat && shown(seat) ? refOf(seat) : null, members, relationships },
        ] as const;
      }),
    );
  }

  /** Asset ids the visibility providers grant each of these readers. */
  private async visibleToAll(campaignId: string, readerIds: readonly string[], db: AppDatabase): Promise<Set<string>> {
    const perReader = await Promise.all(
      readerIds.map(async (actorId) => new Set(await this.assets.listVisibleAssetIds({ campaignId, actorId }, db))),
    );
    const [first, ...others] = perReader;

    return new Set([...(first ?? [])].filter((assetId) => others.every((ids) => ids.has(assetId))));
  }

  // ---------------------------------------------------------------------------
  // Writing
  // ---------------------------------------------------------------------------

  /** Asset and faction in the transaction of the action; any failure undoes both. */
  async createFaction(
    scope: ActionScope,
    params: { actorId: string; campaignId: string },
    input: CreateFactionDto,
  ): Promise<FactionWithAsset> {
    await this.assertSeat(scope.tx, params.campaignId, input.seatLocationAssetId ?? null);

    const { asset } = await this.assets.createBase(
      scope,
      { actorId: params.actorId, campaignId: params.campaignId },
      {
        assetType: "FACTION",
        title: input.name,
        slug: slugify(input.name, { unique: true, fallback: "faction" }),
        summary: input.summary ?? null,
        status: input.status,
        releasedToPlayers: false,
        rulesetPolicy: "NEUTRAL",
      },
    );

    const created = await scope.create(this.trackedFaction, {
      campaignId: params.campaignId,
      assetId: asset.id,
      type: input.type,
      state: input.state,
      seatLocationAssetId: input.seatLocationAssetId ?? null,
      approxMembers: input.approxMembers ?? null,
      epithet: input.epithet ?? null,
      emblem: input.emblem ?? null,
      motto: input.motto ?? null,
      goals: input.goals,
      description: input.description,
      gmNotes: input.gmNotes ?? null,
      secret: input.secret ?? null,
    });

    return this.requireFaction(scope.tx, created.id);
  }

  /**
   * Asset fields first, then the faction. `merged` names the fields of both that kept a newer value
   * from somebody else.
   */
  async updateFaction(
    scope: ActionScope,
    params: { found: FactionWithAsset; actorId: string; command: UpdateFactionDto },
  ): Promise<{ record: FactionWithAsset; merged: string[] }> {
    const { expectedVersion, expectedAssetVersion, secretRevealed, ...fields } = params.command;
    const { faction, asset } = params.found;
    const merged: string[] = [];

    if (asset.status === "ARCHIVED") {
      throw new ConflictError("Archived factions cannot be modified", { assetId: asset.id });
    }

    if (fields.seatLocationAssetId !== undefined && fields.seatLocationAssetId !== faction.seatLocationAssetId) {
      await this.assertSeat(scope.tx, faction.campaignId, fields.seatLocationAssetId);
    }

    const assetPatch = Object.fromEntries(
      Object.entries(ASSET_FIELDS)
        .filter(([key]) => fields[key as keyof typeof ASSET_FIELDS] !== undefined)
        .map(([key, column]) => [column, fields[key as keyof typeof ASSET_FIELDS]]),
    );

    if (Object.keys(assetPatch).length > 0) {
      const result = await this.assets.updateMetadata(scope, {
        assetId: asset.id,
        expectedVersion: expectedAssetVersion,
        actorId: params.actorId,
        patch: assetPatch,
      });

      merged.push(...result.merged.map((field) => ASSET_FIELD_NAMES[field] ?? field));
    }

    const set: Record<string, unknown> = Object.fromEntries(
      Object.entries(fields).filter(([key, value]) => value !== undefined && !(key in ASSET_FIELDS)),
    );

    if (secretRevealed !== undefined) {
      // Revealing again keeps the time of the first reveal; a changed text of a revealed secret stays revealed.
      set.secretRevealedAt = secretRevealed ? (faction.secretRevealedAt ?? new Date()) : null;
    } else if (set.secret === null) {
      // Without a secret there is nothing revealed.
      set.secretRevealedAt = null;
    }

    if (Object.keys(set).length > 0) {
      const result = await scope.change(this.trackedFaction, faction.id, async (current) => ({
        set: await withBaseGroup(
          scope,
          this.trackedFaction,
          current,
          ["secret", "secretRevealedAt"],
          set,
          expectedVersion,
        ),
        baseVersion: expectedVersion,
      }));

      merged.push(...result.merged.map((field) => ROW_FIELD_NAMES[field] ?? field));
      if (faction.secretRevealedAt === null && result.row.secretRevealedAt !== null) {
        // The chronicle: the players who read the faction learn its secret now.
        scope.emit(
          chronicledEvent(
            CHRONICLED_EVENTS.secretRevealed,
            faction.campaignId,
            { kind: "STORY", code: "content.secretRevealed", params: { assetType: asset.assetType }, subjectAssetId: asset.id, visibility: "PLAYERS" },
            { factionId: faction.id },
          ),
        );
      }
    }

    return { record: await this.requireFaction(scope.tx, faction.id), merged };
  }

  /**
   * The seat must be an active place of the campaign when it is set. It is no reference: archiving
   * the place later stays possible, and the faction keeps naming it.
   */
  private async assertSeat(db: AppDatabase, campaignId: string, seatLocationAssetId: string | null): Promise<void> {
    if (seatLocationAssetId === null) {
      return;
    }

    const [place] = (await this.assets.findMany([seatLocationAssetId], db)).values();

    if (!place || place.assetType !== "LOCATION" || place.campaignId !== campaignId) {
      throw seatIssue("LOCATION_MISSING", "The place doesn't exist");
    }

    if (place.status === "ARCHIVED") {
      throw seatIssue("LOCATION_ARCHIVED", "Factions can't have their seat in archived places");
    }
  }
}

function memberRoleOf(link: AssetLinkRow): FactionMemberDto["role"] | undefined {
  return FACTION_MEMBER_ROLES.find((item) => item === (link.metadata as { role?: unknown }).role);
}

function seatIssue(code: string, message: string): ConflictError {
  return new ConflictError(message, { issues: [{ path: ["seatLocationAssetId"], code, message }] });
}
