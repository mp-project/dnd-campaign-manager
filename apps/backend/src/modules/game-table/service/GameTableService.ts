import type { PublicService } from "#core/app/publicService";
import type { CampaignAccessPort } from "#core/campaign/campaignAccess";
import { campaignRoleOf } from "#core/content/viewer";
import { CHRONICLED_EVENTS, chronicledDomainEvent, chronicledEvent } from "#core/chronicle/events";
import { lockForKey } from "#core/db/advisoryLock";
import type { AppDatabase, TransactionManager } from "#core/db/pool";
import { ConflictError, NotFoundError } from "#core/error/http/index";
import type { ActionScope } from "#core/history/types";
import type { EventBus } from "#core/events/EventBus";
import type { AssetsService } from "#src/modules/assets/index";
import type { CampaignStateModuleDependencies } from "#src/modules/campaign-state/index";
import type { CharactersModuleDependencies } from "#src/modules/characters/index";
import { type ResponseGameTableDto, toGameTableVisit } from "#src/modules/game-table/domain/dto/ResponseGameTableDto";
import type {
  ApplySceneEffectDto,
  ChangeSceneDto,
  MoveCharactersDto,
  ShowOnBoardDto,
  TakeSceneBackDto,
  UpdateGameTableVisitDto,
} from "#src/modules/game-table/domain/dto/RunGameTableDto";
import type {
  GameTableRepository,
  GameTableRunRow,
  GameTableVisitRow,
} from "#src/modules/game-table/domain/repository/GameTableRepository";
import type { QuestsModuleDependencies } from "#src/modules/quests/index";
import type { ContentSharesModuleDependencies } from "#src/modules/content-shares/index";
import type { MediaModuleDependencies } from "#src/modules/media/index";
import type { ItemsModuleDependencies } from "#src/modules/items/index";
import type { ReputationModuleDependencies } from "#src/modules/reputation/index";
import type { SessionsModuleDependencies } from "#src/modules/sessions/index";
import {
  type ConditionCheck,
  type ConditionFacts,
  conditionLeaves,
  evaluateCondition,
  type PlayedStoryline,
  type StorylineCondition,
  type StorylinesModuleDependencies,
} from "#src/modules/storylines/index";

/** The modules whose state the table shows and evaluates. */
type GameTableSources = {
  assets: PublicService<AssetsService>;
  sessions: SessionsModuleDependencies["service"];
  storylines: StorylinesModuleDependencies["service"];
  campaignState: CampaignStateModuleDependencies["service"];
  quests: QuestsModuleDependencies["service"];
  reputation: ReputationModuleDependencies["service"];
  characters: CharactersModuleDependencies["service"];
  itemInstances: ItemsModuleDependencies["instances"];
  contentShares: ContentSharesModuleDependencies["service"];
  media: MediaModuleDependencies["service"];
  campaignAccess: CampaignAccessPort;
};

/** A change at the table: who makes it, in which campaign, when. */
export type TableChange = { campaignId: string; actorId: string | null; now: Date };

/** The share made or widened by showing content; null: all players saw it already. */
type BoardReveal = { shareId: string; change: "created" | "updated" } | null;

type RunningTable = { sessionId: string; run: GameTableRunRow };

/** The asset type of a scene, shown without a share. */
export const SCENE_TYPE = "STORYLINE_SECTION";

/** Characters are shown to whoever reads them, without a share. */
export const CHARACTER_TYPE = "PLAYER_CHARACTER";

const FREELY_TAKEN: ConditionCheck = { result: "MET", facts: [] };
const NEVER_COUNTS: ConditionCheck = { result: "UNMET", facts: [] };

/**
 * The game table of a campaign: the running session, the playthrough across all sessions (which
 * scenes were played with which outcome), and where the characters are. Changing scenes and moving
 * characters need a running session; outcomes of earlier scenes are corrected at any time. All
 * changes of one campaign's table wait for each other.
 */
export class GameTableService {
  constructor(
    public readonly db: AppDatabase,
    public readonly transactionManager: TransactionManager,
    public readonly repository: GameTableRepository,
    private readonly sources: GameTableSources,
    private readonly events: EventBus,
  ) {}

  async tableOf(campaignId: string, db: AppDatabase = this.db): Promise<ResponseGameTableDto> {
    const running = await this.sources.sessions.running(campaignId, db);
    const run = running ? await this.repository.findRun(db, running.session.id) : null;
    const visits = await this.repository.listVisits(db, campaignId);
    const group = await this.sources.characters.groupOf(campaignId, db);
    const whereabouts = new Map(
      (await this.repository.listWhereabouts(db, campaignId)).map((row) => [row.characterAssetId, row.locationAssetId]),
    );
    const places = await this.repository.listVisitedPlaces(db, campaignId);
    const named = await this.sources.assets.findMany(
      [...visits.map((visit) => visit.sectionAssetId), ...places.map((place) => place.locationAssetId)],
      db,
    );
    const present = new Set(run?.presentUserIds ?? []);
    const placeIds = [...new Set(places.map((place) => place.locationAssetId))];

    return {
      session:
        running?.session.startedAt
          ? {
              id: running.session.id,
              assetId: running.asset.id,
              version: running.session.version,
              name: running.asset.title,
              number: running.session.number,
              startedAt: running.session.startedAt.toISOString(),
              pausedAt: run?.pausedAt?.toISOString() ?? null,
              pausedMs: run?.pausedMs ?? 0,
              presentUserIds: run?.presentUserIds ?? [],
            }
          : null,
      scene: await this.sceneOf(campaignId, visits, db),
      board: run ? await this.boardOf(run, db) : null,
      visits: visits.map((visit) => toGameTableVisit(visit, named.get(visit.sectionAssetId)?.title ?? null)),
      characters: group.map((character) => ({
        ...character,
        present: character.playerId !== null && present.has(character.playerId),
        locationAssetId: whereabouts.get(character.assetId) ?? null,
      })),
      places: placeIds.flatMap((assetId) => {
        const asset = named.get(assetId);
        const visitors = places.filter((place) => place.locationAssetId === assetId);
        const last = visitors[0];

        return asset && last
          ? [
              {
                assetId,
                name: asset.title,
                visitedBy: visitors.map((visitor) => visitor.characterAssetId),
                lastVisitedAt: last.arrivedAt.toISOString(),
              },
            ]
          : [];
      }),
    };
  }

  /** What the players' board shows; null also for content archived or hidden from players meanwhile. */
  private async boardOf(run: GameTableRunRow, db: AppDatabase): Promise<ResponseGameTableDto["board"]> {
    if (!run.shownAt) return null;
    if (run.shownMediaId) {
      return { assetId: null, assetType: null, name: null, mediaId: run.shownMediaId, variantKey: null, shownAt: run.shownAt.toISOString() };
    }
    if (!run.shownAssetId) return null;

    const asset = (await this.sources.assets.findMany([run.shownAssetId], db)).get(run.shownAssetId);
    const stands =
      asset?.assetType === SCENE_TYPE
        ? asset.status !== "ARCHIVED"
        : asset?.status === "ACTIVE" &&
          (asset.assetType === CHARACTER_TYPE || (await this.sources.contentShares.isShared(run.campaignId, asset.id, db)));

    return asset && stands
      ? {
          assetId: asset.id,
          assetType: asset.assetType,
          name: asset.title,
          mediaId: null,
          variantKey: run.shownVariantKey,
          shownAt: run.shownAt.toISOString(),
        }
      : null;
  }

  /** The current scene's variants, ways and side scenes against the game's state; null in free play. */
  private async sceneOf(
    campaignId: string,
    visits: readonly GameTableVisitRow[],
    db: AppDatabase,
  ): Promise<ResponseGameTableDto["scene"]> {
    const current = visits.find((visit) => visit.leftAt === null);
    const graph = current ? await this.sources.storylines.playedGraphOf(campaignId, current.sectionId, db) : null;
    const scene = graph?.sections.find((section) => section.id === current?.sectionId);

    if (!current || !graph || !scene) return null;

    const ways = graph.connections.filter((connection) => connection.fromSectionId === scene.id);
    const sides = graph.sections.filter((section) => section.kind === "SIDE" && section.active && section.id !== scene.id);
    const facts = await this.factsFor(
      campaignId,
      [
        ...scene.variants.map((variant) => variant.condition),
        ...ways.map((way) => way.condition),
        ...sides.map((side) => side.entryCondition),
      ],
      { graph, visits },
      db,
    );
    const check = (condition: StorylineCondition | null, without: ConditionCheck) =>
      condition ? evaluateCondition(condition, facts) : without;
    const variants = scene.variants.map(({ key, condition }) => ({ key, check: check(condition, NEVER_COUNTS) }));

    return {
      visitId: current.id,
      storylineId: graph.id,
      sectionId: scene.id,
      sectionAssetId: scene.assetId,
      activeVariantKey: variants.find((variant) => variant.check.result === "MET")?.key ?? null,
      variants,
      ways: ways.map((way) => ({ key: way.key, check: check(way.condition, FREELY_TAKEN) })),
      sideScenes: sides.map((side) => ({
        sectionId: side.id,
        visits: visits.filter((visit) => visit.sectionId === side.id).length,
        check: check(side.entryCondition, FREELY_TAKEN),
      })),
    };
  }

  /** Loads only what the conditions ask for. */
  private async factsFor(
    campaignId: string,
    conditions: readonly (StorylineCondition | null)[],
    played: { graph: PlayedStoryline; visits: readonly GameTableVisitRow[] },
    db: AppDatabase,
  ): Promise<ConditionFacts> {
    const leaves = conditions.flatMap((condition) => (condition ? conditionLeaves(condition) : [])).map((leaf) => leaf.condition);
    const questIds = leaves.flatMap((leaf) => (leaf.type === "QUEST_STATE" ? [leaf.questAssetId] : []));
    const subjectIds = leaves.flatMap((leaf) => (leaf.type === "REPUTATION_TIER" ? [leaf.subjectAssetId] : []));
    const flags = leaves.some((leaf) => leaf.type === "FLAG") ? await this.sources.campaignState.listFlags(campaignId, db) : [];
    const withOutcomes = new Set(played.graph.sections.filter((section) => section.outcomeKeys.length > 0).map((section) => section.id));
    const scenes = new Map<string, { outcomeKeys: Set<string>; undecided: boolean }>();

    for (const visit of played.visits) {
      const scene = scenes.get(visit.sectionId) ?? { outcomeKeys: new Set<string>(), undecided: false };

      if (visit.outcomeKey) scene.outcomeKeys.add(visit.outcomeKey);
      else if (withOutcomes.has(visit.sectionId)) scene.undecided = true;
      scenes.set(visit.sectionId, scene);
    }

    return {
      played: scenes,
      flags: new Map(flags.map((flag) => [flag.id, flag.isSet])),
      quests: await this.sources.quests.statesOf(campaignId, [...new Set(questIds)], db),
      tiers: await this.sources.reputation.tiersOf(campaignId, [...new Set(subjectIds)], db),
    };
  }

  /**
   * The table of a session started in the same transaction: who is there, and its planned start
   * scene if it names one still playable; else the story goes on where the group stopped.
   */
  async open(
    tx: AppDatabase,
    change: TableChange,
    session: { id: string; startSectionAssetId: string | null },
    presentUserIds: string[],
  ): Promise<void> {
    await this.lock(tx, change.campaignId);
    await this.assertMembers(tx, change.campaignId, presentUserIds);
    await this.repository.createRun(tx, { sessionId: session.id, campaignId: change.campaignId, presentUserIds });

    const sectionId = session.startSectionAssetId
      ? await this.sources.storylines.playableSectionId(change.campaignId, session.startSectionAssetId, tx)
      : null;
    const current = await this.repository.findCurrentVisit(tx, change.campaignId);

    if (!sectionId || current?.sectionId === sectionId) return;

    await this.enter(tx, change, { sessionId: session.id, sectionId, current, planned: true, deduceOutcome: true });
  }

  /** The start was taken back: the run goes; scenes entered meanwhile stay and are taken back one by one. */
  async discardRun(tx: AppDatabase, campaignId: string, sessionId: string): Promise<void> {
    await this.lock(tx, campaignId);
    await this.repository.deleteRun(tx, sessionId);
  }

  async pause(tx: AppDatabase, change: TableChange, paused: boolean): Promise<RunningTable> {
    const table = await this.requireRunning(tx, change.campaignId);
    const { run, sessionId } = table;

    if (paused && !run.pausedAt) {
      await this.repository.updateRun(tx, sessionId, { pausedAt: change.now });
    }
    if (!paused && run.pausedAt) {
      const length = Math.max(0, change.now.getTime() - run.pausedAt.getTime());
      await this.repository.updateRun(tx, sessionId, { pausedAt: null, pausedMs: run.pausedMs + length });
    }

    return table;
  }

  /**
   * Puts a scene, story content, a character or a picture on the players' board; story content is
   * revealed to all players with it.
   */
  async showOnBoard(
    tx: AppDatabase,
    change: TableChange & { actorId: string },
    { assetId, variantKey, mediaId }: ShowOnBoardDto,
  ): Promise<RunningTable & { reveal: BoardReveal }> {
    const table = await this.requireRunning(tx, change.campaignId);
    let reveal: BoardReveal = null;

    if (mediaId) await this.sources.media.requireCampaignPicture(change.campaignId, mediaId, tx);
    if (assetId) {
      const asset = (await this.sources.assets.findMany([assetId], tx)).get(assetId);

      if (!asset || asset.campaignId !== change.campaignId) throw new NotFoundError("Content not found");
      if (asset.assetType === SCENE_TYPE) {
        if (asset.status === "ARCHIVED") throw new ConflictError("The scene is archived", { reason: "sceneArchived" });
      } else if (asset.assetType === CHARACTER_TYPE) {
        if (asset.status !== "ACTIVE") throw new ConflictError("Only an active character is shown", { reason: "characterMissing" });
      } else {
        reveal = await this.sources.contentShares.revealToAll(tx, change, assetId);
      }
    }
    await this.repository.updateRun(tx, table.sessionId, {
      shownAssetId: assetId,
      shownMediaId: assetId ? null : mediaId,
      shownVariantKey: assetId ? variantKey : null,
      shownAt: assetId || mediaId ? change.now : null,
    });

    return { ...table, reveal };
  }

  async changePresent(tx: AppDatabase, change: TableChange, presentUserIds: string[]): Promise<RunningTable> {
    const table = await this.requireRunning(tx, change.campaignId);
    const known = new Set(table.run.presentUserIds);

    await this.assertMembers(
      tx,
      change.campaignId,
      presentUserIds.filter((id) => !known.has(id)),
    );
    await this.repository.updateRun(tx, table.sessionId, { presentUserIds });

    return table;
  }

  /** Leaves the current scene for another one, or for free play. */
  async changeScene(tx: AppDatabase, change: TableChange, command: ChangeSceneDto): Promise<RunningTable> {
    const table = await this.requireRunning(tx, change.campaignId);
    const current = await this.currentVisit(tx, change.campaignId, command.expectedVisitId);

    if (command.outcomeKey !== undefined && current) {
      await this.noteOutcome(tx, current, command.outcomeKey);
      current.outcomeKey = command.outcomeKey;
    }
    if (command.sectionId === null) {
      if (!current) throw new ConflictError("The group plays freely already", { reason: "sameScene" });
      await this.repository.updateVisit(tx, current.id, { leftAt: change.now });
      return table;
    }
    if (current?.sectionId === command.sectionId) {
      throw new ConflictError("The group is in this scene already", { reason: "sameScene" });
    }
    await this.enter(tx, change, { sessionId: table.sessionId, sectionId: command.sectionId, current, planned: false, deduceOutcome: command.outcomeKey === undefined });

    return table;
  }

  /**
   * Takes the last change of scene back: a scene entered by mistake goes from the playthrough and the
   * one before is current again (or free play); from free play, the scene left last.
   */
  async takeSceneBack(tx: AppDatabase, change: TableChange, command: TakeSceneBackDto): Promise<RunningTable> {
    const table = await this.requireRunning(tx, change.campaignId);
    const current = await this.currentVisit(tx, change.campaignId, command.expectedVisitId);
    const previous = current
      ? current.previousVisitId && (await this.repository.findVisit(tx, change.campaignId, current.previousVisitId))
      : await this.repository.findLastVisit(tx, change.campaignId);

    if (!current && !previous) {
      throw new ConflictError("No scene was played yet", { reason: "nothingToTakeBack" });
    }
    if (current) await this.repository.deleteVisit(tx, current.id);
    if (previous) await this.repository.updateVisit(tx, previous.id, { leftAt: null });

    return table;
  }

  /** Outcome and steps of a scene played, also long after. */
  async updateVisit(tx: AppDatabase, change: TableChange, visitId: string, command: UpdateGameTableVisitDto): Promise<void> {
    await this.lock(tx, change.campaignId);
    const visit = await this.repository.findVisit(tx, change.campaignId, visitId);

    if (!visit) throw new NotFoundError("Scene of the playthrough not found");

    if (command.outcomeKey !== undefined) await this.noteOutcome(tx, visit, command.outcomeKey);
    if (command.step) {
      const { key, done } = command.step;
      const graph = await this.sources.storylines.playedGraphOf(visit.campaignId, visit.sectionId, tx);

      if (done && !graph?.sections.find((section) => section.id === visit.sectionId)?.stepKeys.includes(key)) {
        throw new ConflictError("The scene has no such step", { reason: "stepMissing" });
      }
      const others = visit.doneStepKeys.filter((other) => other !== key);

      await this.repository.updateVisit(tx, visit.id, { doneStepKeys: done ? [...others, key] : others });
    }
  }

  /**
   * Takes over one effect of a scene played (409 `effectApplied` a second time): a flag, a quest's
   * state, the group's reputation, or an item handed to a character. Each is a change of its own
   * module with its history; the visit remembers it.
   */
  async applyEffect(
    scope: ActionScope,
    campaignId: string,
    target: { visitId: string; effectKey: string },
    command: ApplySceneEffectDto,
  ): Promise<void> {
    await this.lock(scope.tx, campaignId);
    const visit = await this.repository.findVisit(scope.tx, campaignId, target.visitId);
    const graph = visit ? await this.sources.storylines.playedGraphOf(campaignId, visit.sectionId, scope.tx) : null;
    const scene = graph?.sections.find((section) => section.id === visit?.sectionId);
    const effect = scene?.effects.find((entry) => entry.key === target.effectKey);

    if (!visit || !scene || !effect) throw new NotFoundError("Effect of the scene not found");
    if (visit.appliedEffectKeys.includes(effect.key)) {
      throw new ConflictError("The effect was taken over already", { reason: "effectApplied" });
    }
    if (effect.outcomeKey !== null && effect.outcomeKey !== visit.outcomeKey) {
      throw new ConflictError("The effect follows another outcome", { reason: "effectOutcome" });
    }

    switch (effect.type) {
      case "FLAG":
        await this.sources.campaignState.setFlag(scope, { campaignId, flagId: effect.flagId, isSet: effect.set });
        break;
      case "QUEST_STATE":
        await this.sources.quests.moveTo(scope, campaignId, effect.questAssetId, effect.state);
        break;
      case "REPUTATION":
        await this.sources.reputation.adjustSubject(scope, campaignId, {
          subjectAssetId: effect.subjectAssetId,
          delta: effect.delta,
          note: effect.note ?? scene.name,
        });
        break;
      case "ITEM": {
        const group = await this.sources.characters.groupOf(campaignId, scope.tx);
        const character = group.find((entry) => entry.assetId === command.characterAssetId);

        if (!character) throw new ConflictError("The item goes to a character of the group", { reason: "characterMissing" });

        await this.sources.itemInstances.handOut(scope, campaignId, {
          itemAssetId: effect.itemAssetId,
          quantity: effect.quantity,
          characterAssetId: character.assetId,
        });
      }
    }
    await this.repository.updateVisit(scope.tx, visit.id, { appliedEffectKeys: [...visit.appliedEffectKeys, effect.key] });
  }

  /** Enters a scene; the one before is left, and the way there says whether the group left the plan. */
  private async enter(
    tx: AppDatabase,
    change: TableChange,
    input: { sessionId: string; sectionId: string; current: GameTableVisitRow | null; planned: boolean; deduceOutcome: boolean },
  ): Promise<void> {
    const { current } = input;
    const graph = await this.sources.storylines.playedGraphOf(change.campaignId, input.sectionId, tx);
    const target = graph?.sections.find((section) => section.id === input.sectionId);

    if (!graph || !target) throw new NotFoundError("Scene not found");
    if (!target.active) throw new ConflictError("The scene is archived", { reason: "sceneArchived" });

    const from = current ? await this.sources.storylines.playedGraphOf(change.campaignId, current.sectionId, tx) : null;

    if (current) {
      await this.repository.updateVisit(tx, current.id, {
        leftAt: change.now,
        outcomeKey: current.outcomeKey ?? (input.deduceOutcome ? onlyOutcomeOf(from, current.sectionId, target.id) : null),
      });
    }
    const visit = await this.repository.createVisit(tx, {
      campaignId: change.campaignId,
      sessionId: input.sessionId,
      sectionId: target.id,
      storylineId: graph.id,
      sectionAssetId: target.assetId,
      offPlan: !input.planned && leavesPlan(from, current, { storyline: graph, sectionId: target.id }),
      previousVisitId: current?.id ?? null,
      enteredAt: change.now,
    });

    await this.events.record(tx, [
      chronicledDomainEvent(
        chronicledEvent(
          CHRONICLED_EVENTS.sceneEntered,
          change.campaignId,
          { kind: "STORY", code: "scene.entered", params: {}, subjectAssetId: target.assetId, visibility: "GM_ONLY" },
          { visitId: visit.id },
        ),
        change.actorId,
        change.now,
      ),
    ]);
  }

  private async noteOutcome(tx: AppDatabase, visit: GameTableVisitRow, outcomeKey: string | null): Promise<void> {
    if (outcomeKey !== null) {
      const graph = await this.sources.storylines.playedGraphOf(visit.campaignId, visit.sectionId, tx);

      if (!graph?.sections.find((section) => section.id === visit.sectionId)?.outcomeKeys.includes(outcomeKey)) {
        throw new ConflictError("The scene has no such outcome", { reason: "outcomeMissing" });
      }
    }
    await this.repository.updateVisit(tx, visit.id, { outcomeKey });
  }

  /** Characters arrive at a place of the campaign; those already there stay without a new arrival. */
  async moveCharacters(tx: AppDatabase, change: TableChange, command: MoveCharactersDto): Promise<RunningTable> {
    const table = await this.requireRunning(tx, change.campaignId);
    const { locationAssetId } = command;
    const group = await this.sources.characters.groupOf(change.campaignId, tx);
    const chosen = new Set(command.characterAssetIds);
    const characters = group.filter((character) => chosen.has(character.assetId));

    if (characters.length !== chosen.size) throw new NotFoundError("Character not found");
    if (locationAssetId) {
      const place = (await this.sources.assets.findMany([locationAssetId], tx)).get(locationAssetId);

      if (!place || place.campaignId !== change.campaignId || place.assetType !== "LOCATION") throw new NotFoundError("Place not found");
      if (place.status === "ARCHIVED") throw new ConflictError("The place is archived", { reason: "placeArchived" });
    }

    const whereabouts = new Map(
      (await this.repository.listWhereabouts(tx, change.campaignId)).map((row) => [row.characterAssetId, row.locationAssetId]),
    );
    const arriving = characters.filter((character) => (whereabouts.get(character.assetId) ?? null) !== locationAssetId);

    await this.repository.createArrivals(
      tx,
      arriving.map((character) => ({
        campaignId: change.campaignId,
        sessionId: table.sessionId,
        characterAssetId: character.assetId,
        locationAssetId,
        arrivedAt: change.now,
      })),
    );
    if (arriving.length > 0 && locationAssetId) {
      const present = new Set(table.run.presentUserIds);
      const atTable = group.filter((character) => character.playerId !== null && present.has(character.playerId));

      await this.events.record(tx, [
        chronicledDomainEvent(
          chronicledEvent(CHRONICLED_EVENTS.locationEntered, change.campaignId, {
            kind: "LOCATION",
            code: "location.entered",
            params: {
              whole: atTable.length > 0 && atTable.every((character) => chosen.has(character.assetId)),
              count: arriving.length,
              characterAssetId: arriving.length === 1 ? (arriving[0]?.assetId ?? null) : null,
            },
            subjectAssetId: locationAssetId,
            visibility: "PLAYERS",
          }),
          change.actorId,
          change.now,
        ),
      ]);
    }

    return table;
  }

  private lock(tx: AppDatabase, campaignId: string): Promise<void> {
    return lockForKey(tx, `game-table:${campaignId}`);
  }

  private async requireRunning(tx: AppDatabase, campaignId: string): Promise<RunningTable> {
    await this.lock(tx, campaignId);
    const running = await this.sources.sessions.running(campaignId, tx);
    const run = running ? await this.repository.findRun(tx, running.session.id) : null;

    if (!running || !run) throw new ConflictError("No session of the campaign runs", { reason: "notRunning" });

    return { sessionId: running.session.id, run };
  }

  private async currentVisit(tx: AppDatabase, campaignId: string, expectedVisitId: string | null): Promise<GameTableVisitRow | null> {
    const current = await this.repository.findCurrentVisit(tx, campaignId);

    if ((current?.id ?? null) !== expectedVisitId) {
      throw new ConflictError("The scene changed meanwhile", { reason: "sceneChanged" });
    }

    return current;
  }

  private async assertMembers(tx: AppDatabase, campaignId: string, userIds: readonly string[]): Promise<void> {
    const outsiders: string[] = [];

    for (const userId of userIds) {
      if (campaignRoleOf(await this.sources.campaignAccess.findCampaignRole(campaignId, userId, tx)) === null) outsiders.push(userId);
    }
    if (outsiders.length > 0) {
      throw new ConflictError("Only members of the campaign sit at the table", { reason: "notMember", userIds: outsiders });
    }
  }
}

/** The outcome a way stands for when it is the only one leading there and starts from one outcome alone. */
function onlyOutcomeOf(from: PlayedStoryline | null, fromSectionId: string, toSectionId: string): string | null {
  const ways = from?.connections.filter((way) => way.fromSectionId === fromSectionId && way.toSectionId === toSectionId) ?? [];
  const [way] = ways;

  return ways.length === 1 && way?.outcomeKeys.length === 1 ? (way.outcomeKeys[0] ?? null) : null;
}

/**
 * Whether entering the scene leaves the plan: no way of the storyline leads there from the current
 * scene at its outcome, and neither is a side scene, the start of something new or the storyline an
 * end goes on in.
 */
function leavesPlan(
  from: PlayedStoryline | null,
  current: GameTableVisitRow | null,
  to: { storyline: PlayedStoryline; sectionId: string },
): boolean {
  const left = from?.sections.find((section) => section.id === current?.sectionId);
  const entered = to.storyline.sections.find((section) => section.id === to.sectionId);

  if (!from || !current || !left || left.kind === "SIDE" || entered?.kind === "SIDE") return false;
  if (from.id !== to.storyline.id) return left.nextStorylineAssetId !== to.storyline.assetId;

  return !from.connections.some(
    (way) =>
      way.fromSectionId === left.id &&
      way.toSectionId === to.sectionId &&
      (way.outcomeKeys.length === 0 || current.outcomeKey === null || way.outcomeKeys.includes(current.outcomeKey)),
  );
}
