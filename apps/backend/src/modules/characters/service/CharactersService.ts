import { randomInt } from "node:crypto";

import { type SQL, sql } from "drizzle-orm";

import type { PublicService } from "#core/app/publicService";
import type { CampaignAccessPort } from "#core/campaign/campaignAccess";
import { editRoutePrefix } from "#core/content/editRoutes";
import { withAskedLanguage, withShownLanguage } from "#core/content/shownLanguage";
import { campaignRoleOf, contentViewOf, type ContentViewer } from "#core/content/viewer";
import type { AppDatabase, TransactionManager } from "#core/db/pool";
import { ConflictError, ForbiddenError, NotFoundError } from "#core/error/http/index";
import { CHRONICLED_EVENTS, chronicledEvent } from "#core/chronicle/events";
import type { ActionScope } from "#core/history/types";
import type { CampaignRole, RequestContext } from "#core/http/requestContext";
import { isSysAdminRole } from "#core/permissions/roles";
import {
  assetContentWriter,
  type AssetRow,
  type AssetsService,
  type ContentAccess,
  type ContentReference,
  type ContentWriter,
  slugify,
} from "#src/modules/assets/index";
import type { CarriedOverDto, CreateCharacterDto } from "#src/modules/characters/domain/dto/CreateCharacterDto";
import {
  type CharacterNamedDto,
  type ResponseCharacterDto,
  type ResponseCharacterFullDto,
  type ResponseCharacterListDto,
  type ResponseCharacterPreviewDto,
  toCharacterFullResponse,
  toCharacterGroupResponse,
  toCharacterListItemFull,
  toComputedResponse,
} from "#src/modules/characters/domain/dto/ResponseCharacterDto";
import type { PreviewCharacterDto } from "#src/modules/characters/domain/dto/PreviewCharacterDto";
import type { ChangeCharacterStateDto } from "#src/modules/characters/domain/dto/ChangeCharacterStateDto";
import type { UpdateCharacterDto } from "#src/modules/characters/domain/dto/UpdateCharacterDto";
import type {
  CharacterRow,
  CharactersRepository,
  CharacterWithAsset,
} from "#src/modules/characters/domain/repository/CharactersRepository";
import { createTrackedCharacter, type TrackedCharacter } from "#src/modules/characters/history/TrackedCharacter";
import type { CharacterChoicesService } from "#src/modules/characters/service/CharacterChoicesService";
import {
  type CharacterBuild,
  CHARACTER_PARTS,
  type ResolvedCharacter,
  type CharacterPart,
  type CharacterSheetService,
  sourcesOf,
} from "#src/modules/characters/service/CharacterSheetService";
import { type CharacterStateService, stateLimitsOf } from "#src/modules/characters/service/CharacterStateService";
import type { CharacterInventoryService } from "#src/modules/characters/service/CharacterInventoryService";
import { CHARACTER_EXPERIENCE_MAX } from "#src/modules/characters/domain/entities/CharactersTable";
import type { AwardExperienceDto, GrantMilestoneDto, ResponseProgressChangeDto } from "#src/modules/characters/domain/dto/ProgressDto";
import type { LevelUpDto } from "#src/modules/characters/domain/dto/LevelUpDto";
import { grownClassOf, rollsWithNewLevel } from "#src/modules/characters/domain/LevelProgress";
import { type CharacterProgressService, totalLevelOf } from "#src/modules/characters/service/CharacterProgressService";

type CharacterPath = { campaignId: string; characterId: string };

/** The types of characters for the shared write use cases; characters only exist in a campaign. */
export type CharacterContent = {
  path: CharacterPath;
  found: CharacterWithAsset;
  record: CharacterWithAsset;
  create: CreateCharacterDto;
  update: UpdateCharacterDto;
};

const NOT_FOUND = "Character not found";
const PARTS: readonly CharacterPart[] = ["species", "background", "classes", "feats"];
const ASSET_FIELD_NAMES: Record<string, string> = { title: "name" };

/**
 * The characters of a campaign, each an asset of type `PLAYER_CHARACTER` (authored content): the asset
 * holds name, summary and status, the character row what the character is built of (species,
 * background, classes, feats with their answers), its ability scores, overrides and texts. The
 * sheet is computed when read (`CharacterSheetService`).
 *
 * Every member reads every character of the campaign; the player it belongs to, game master,
 * editors and administrators in full, other players as the group's short view. The player writes
 * their character (`authorOf`: the player, else whoever created it), game master and editors all
 * of them; only they assign a character to a player and write GM notes.
 */
export class CharactersService {
  public readonly trackedCharacter: TrackedCharacter;
  /** Loading and writing for the shared write use cases. */
  public readonly writer: ContentWriter<CharacterContent>;

  constructor(
    public readonly db: AppDatabase,
    public readonly transactionManager: TransactionManager,
    public readonly repository: CharactersRepository,
    private readonly assets: PublicService<AssetsService>,
    private readonly campaignAccess: CampaignAccessPort,
    private readonly sheets: CharacterSheetService,
    private readonly choices: CharacterChoicesService,
    public readonly states: CharacterStateService,
    public readonly inventory: CharacterInventoryService,
    public readonly progress: CharacterProgressService,
  ) {
    this.trackedCharacter = createTrackedCharacter({
      resolveRole: async (campaignId, actorId, tx) =>
        campaignRoleOf(await campaignAccess.findCampaignRole(campaignId, actorId, tx)),
      assertAssetChangeable: async (assetId, tx) => {
        const asset = await assets.requireAsset(tx, assetId);

        if (asset.status === "ARCHIVED") {
          throw new ConflictError("Archived characters cannot be modified", { assetId });
        }
      },
    });
    this.writer = {
      ...assetContentWriter<CharacterContent>(assets, {
        requireForWrite: (db, path) => this.requireCharacter(db, path),
        create: (scope, owner, command) => this.createCharacter(scope, owner, command),
        update: (scope, change) => this.updateCharacter(scope, change),
        reload: (db, found) => this.requireCharacter(db, pathOf(found)),
      }),
      // Every member creates characters; which character is checked once it is loaded.
      assertCanWrite: (context, campaignId, db) =>
        assets.assertCanWriteAuthored(context, "EDIT", { campaignId: campaignId as string }, db, NOT_FOUND),
      assertMayChange: async (context, found, action, db) => {
        await assets.assertCanWriteAuthored(
          context,
          action,
          { campaignId: found.character.campaignId, asset: found.asset },
          db,
          NOT_FOUND,
        );
      },
    };
  }

  // ---------------------------------------------------------------------------
  // Who reads and writes a character (the kernel asks through the content type's `privacy`)
  // ---------------------------------------------------------------------------

  /** Every character of the campaign: members read them all, others' as the group view. */
  readableAssetIds(input: { campaignId: string }): SQL {
    return this.repository.campaignAssetIdsQuery(input.campaignId);
  }

  /**
   * What a player reads because their own characters use it (a visibility provider): what the
   * characters are built of (species, variants, background, classes, subclasses, feats, spells),
   * the features and spells that content grants, and the items they hold that the player knows as
   * identified, released or not. Read from the reference index, so nothing stored is parsed.
   */
  assignedContentIds(input: { campaignId: string; actorId: string }): SQL {
    const own = this.repository.authoredAssetIdsQuery(input.campaignId, input.actorId);
    const used = this.assets.campaignAssetsReferencedBy(own, { campaignId: input.campaignId });
    const granted = this.assets.campaignAssetsReferencedBy(used, { campaignId: input.campaignId, types: ["FEATURE", "SPELL"] });
    const given = this.assets.campaignAssetsReferencedBy(granted, { campaignId: input.campaignId, types: ["SPELL", "ITEM"] });
    const items = this.inventory.identifiedHeldItemIds({ campaignId: input.campaignId, owners: own, viewerId: input.actorId });
    return sql`(${used}) union (${granted}) union (${given}) union (${items})`;
  }

  /** The player writes their character; an unassigned one is written by whoever created it. */
  async authorOf(asset: AssetRow, db: AppDatabase): Promise<string | null> {
    const found = await this.repository.findByAssetId(db, asset.id);
    return found?.character.playerId ?? asset.createdBy;
  }

  // ---------------------------------------------------------------------------
  // Reading
  // ---------------------------------------------------------------------------

  async requireCharacter(db: AppDatabase, path: CharacterPath): Promise<CharacterWithAsset> {
    const found = await this.repository.findById(db, path.characterId);

    if (!found || found.character.campaignId !== path.campaignId) {
      throw new NotFoundError(NOT_FOUND);
    }

    return found;
  }

  /** A character of the campaign the viewer reads (every member, in some view). */
  async requireReadableCharacter(access: ContentAccess, path: CharacterPath, db: AppDatabase = this.db): Promise<CharacterWithAsset> {
    const found = await this.requireCharacter(db, path);

    await access.require("MANAGE", found.asset, NOT_FOUND);

    return found;
  }

  /** The characters the viewer reads (`archived`: the archived ones they may change instead), by name. */
  async list(
    access: ContentAccess,
    input: { campaignId: string; archived?: boolean | undefined; playerId?: string | undefined; assetId?: string | undefined },
    db: AppDatabase = this.db,
  ): Promise<CharacterWithAsset[]> {
    return this.repository.list(db, input.campaignId, {
      where: access.listWhere("MANAGE", { status: input.archived ? "ARCHIVED" : undefined }),
      playerId: input.playerId,
      assetId: input.assetId,
    });
  }

  /** For the game table: the campaign's active characters by name, with the account playing each. */
  async groupOf(
    campaignId: string,
    db: AppDatabase = this.db,
  ): Promise<{ id: string; assetId: string; name: string; playerId: string | null }[]> {
    const rows = await this.repository.listActive(db, campaignId);

    return rows.map(({ character, asset }) => ({ id: character.id, assetId: asset.id, name: asset.title, playerId: character.playerId }));
  }

  /** Whether the viewer sees the whole character: its player, game master, editors, administrators. */
  seesWhole(access: ContentAccess, found: CharacterWithAsset): boolean {
    return access.isFullView || found.character.playerId === access.viewer.actorId;
  }

  /** The detail for the viewer: the whole character with its sheet, or the group view. */
  async toResponse(access: ContentAccess, found: CharacterWithAsset, db: AppDatabase = this.db): Promise<ResponseCharacterDto> {
    const named = (await this.namedOf(access, [found], db)).get(found.character.id) as CharacterNamedDto;

    if (!this.seesWhole(access, found)) {
      return toCharacterGroupResponse(found, named);
    }

    // Who sees it whole edits it in place: its own texts stay the original ones.
    const original = await withShownLanguage(null, () =>
      this.requireCharacter(db, { campaignId: found.character.campaignId, characterId: found.character.id }),
    );

    return toCharacterFullResponse(original, { named, ...(await this.wholeSheetOf(found, access, db)), seesGmNotes: access.isFullView });
  }

  /** The list for the viewer: the characters they see whole with their state, the others as the group view. */
  async toListResponse(access: ContentAccess, rows: readonly CharacterWithAsset[], db: AppDatabase = this.db): Promise<ResponseCharacterListDto> {
    const named = await this.namedOf(access, rows, db);

    return {
      data: rows.map((found) => {
        const names = named.get(found.character.id) as CharacterNamedDto;
        return this.seesWhole(access, found) ? toCharacterListItemFull(found, names) : toCharacterGroupResponse(found, names);
      }),
    };
  }

  /** The answer of a write, for the writer (its access is built in the transaction of the action). */
  async toWriteResponse(found: CharacterWithAsset, context: RequestContext, db: AppDatabase): Promise<ResponseCharacterFullDto> {
    const access = await this.accessOf(found.character.campaignId, this.actorIdOf(context), db, isSysAdminRole(context.systemRole));
    const shown = await withAskedLanguage(async () => ({
      named: (await this.namedOf(access, [found], db)).get(found.character.id) as CharacterNamedDto,
      ...(await this.wholeSheetOf(found, access, db)),
    }));

    return toCharacterFullResponse(found, { ...shown, seesGmNotes: access.isFullView });
  }

  /** Sheet, choices and live state of a stored character. */
  private async wholeSheetOf(found: CharacterWithAsset, access: ContentAccess, db: AppDatabase) {
    const sheet = await this.sheetOf(found.character, access, db, { owner: ownerOf(found) });
    const { computed, inventory } = await this.inventory.present(access, sheet.computed, db);
    return {
      ...sheet,
      computed,
      inventory,
      // Measured against the sheet as the reader sees it: resources of features granted by items the
      // reader hasn't identified stay unnamed.
      state: await this.states.stateOf(found, stateLimitsOf(computed), db),
      progress: await this.progress.progressOf(found.character, sheet.computed.levelThresholds, db),
    };
  }

  /** The live state's limits as the reader sees them (no resources of unidentified items' features). */
  async shownStateLimits(access: ContentAccess, resolved: ResolvedCharacter, db: AppDatabase = this.db) {
    return stateLimitsOf((await this.inventory.present(access, resolved, db)).computed);
  }

  /** The computed sheet of a stored character alone, for what is measured against it (the live state). */
  async resolveSheet(found: CharacterWithAsset, access: ContentAccess, db: AppDatabase = this.db): Promise<ResolvedCharacter> {
    return this.sheets.resolve(found.character, { access, db, owner: ownerOf(found) });
  }

  /** The computed sheet and every choice of a build, as the viewer may read the campaign. */
  private async sheetOf(
    build: CharacterBuild,
    access: ContentAccess,
    db: AppDatabase,
    options: { previous?: CharacterBuild | null; checkAnew?: ReadonlySet<CharacterPart>; owner?: { campaignId: string; assetId: string } | null } = {},
  ) {
    const computed = await this.sheets.resolve(build, { access, db, ...options });
    return { computed, choices: await this.choices.describe(build, computed, access, db) };
  }

  /**
   * A build computed without storing it, for the wizard. Content named anew must be content the
   * viewer may use, as on a write; for a stored character (`characterId`, only for those who see
   * it whole) what it already names may have been archived since.
   */
  async preview(access: ContentAccess, input: PreviewCharacterDto & { campaignId: string }, db: AppDatabase = this.db): Promise<ResponseCharacterPreviewDto> {
    let previous: CharacterBuild | null = null;
    let owner: { campaignId: string; assetId: string } | null = null;

    if (input.characterId) {
      const found = await this.requireReadableCharacter(access, { campaignId: input.campaignId, characterId: input.characterId }, db);
      if (!this.seesWhole(access, found)) throw new NotFoundError(NOT_FOUND);
      previous = found.character;
      owner = ownerOf(found);
    }

    const build: CharacterBuild = {
      abilities: input.abilities,
      species: input.species,
      background: input.background,
      classes: input.classes,
      feats: input.feats,
      overrides: input.overrides as CharacterBuild["overrides"],
    };
    const named = (await this.namedOf(access, [{ character: { id: "preview", ...build } }], db)).get("preview") as CharacterNamedDto;

    const { computed, choices } = await this.sheetOf(build, access, db, { previous, checkAnew: CHARACTER_PARTS, owner });

    return { named, computed: toComputedResponse((await this.inventory.present(access, computed, db)).computed), choices };
  }

  /** Species, background and classes of each character by current name, where the viewer reads them. */
  async namedOf(
    access: ContentAccess,
    rows: readonly { character: CharacterBuild & { id: string } }[],
    db: AppDatabase,
  ): Promise<Map<string, CharacterNamedDto>> {
    const ids = rows.flatMap(({ character }) =>
      sourcesOf(character)
        .filter((source) => source.type !== "FEAT" && source.type !== "SPECIES_VARIANT")
        .map((source) => source.assetId),
    );
    const assets = await this.assets.findMany(ids, db);
    const readable = await access.readableIds("READ", [...assets.values()]);
    const ref = (assetId: string | null | undefined) => {
      const asset = assetId ? assets.get(assetId) : undefined;
      return asset && readable.has(asset.id) ? { assetId: asset.id, name: asset.title } : null;
    };

    return new Map(
      rows.map(({ character }) => [
        character.id,
        {
          species: ref(character.species?.speciesAssetId),
          background: ref(character.background?.backgroundAssetId),
          classes: character.classes.map((entry) => ({
            class: ref(entry.classAssetId),
            subclass: ref(entry.subclassAssetId),
            level: entry.level,
          })),
          level: character.classes.reduce((sum, entry) => sum + entry.level, 0),
        },
      ]),
    );
  }

  /** Edit routes for asset-links, for all characters of one request in one query. */
  async findEditRoutes(input: { campaignId: string | null; assetIds: readonly string[] }, db: AppDatabase): Promise<Map<string, string>> {
    if (input.campaignId === null) return new Map();

    const ids = await this.repository.findIdsByAssetIds(db, input.assetIds);

    return new Map([...ids].map(([assetId, id]) => [assetId, `${editRoutePrefix(input.campaignId)}/characters/${id}`]));
  }

  actorIdOf(context: RequestContext): string {
    return this.assets.assertAuthenticated(context);
  }

  // ---------------------------------------------------------------------------
  // Writing
  // ---------------------------------------------------------------------------

  /**
   * Asset and character in the transaction of the action. A player's character is their own;
   * game master and editors may assign it to a player of the campaign. Everything the character
   * is built of is checked as chosen anew.
   */
  async createCharacter(
    scope: ActionScope,
    params: { actorId: string; campaignId: string },
    input: CreateCharacterDto,
  ): Promise<CharacterWithAsset> {
    const role = await this.roleOf(params.campaignId, params.actorId, scope.tx);
    const isPlayer = role === "PLAYER";

    if (isPlayer && input.playerId !== undefined && input.playerId !== null && input.playerId !== params.actorId) {
      throw new ForbiddenError("Only the game master and editors assign characters to players", { reason: "assignPlayer" });
    }

    if (isPlayer && input.gmNotes != null) {
      throw new ForbiddenError("Only the game master and editors write GM notes", { reason: "gmNotes" });
    }

    const playerId = isPlayer ? params.actorId : (input.playerId ?? null);

    if (!isPlayer && playerId !== null) {
      await this.assertPlayer(params.campaignId, playerId, scope.tx);
    }

    const { asset } = await this.assets.createBase(
      scope,
      { actorId: params.actorId, campaignId: params.campaignId },
      {
        assetType: "PLAYER_CHARACTER",
        title: input.name,
        // Names may repeat, and characters are found by id.
        slug: slugify(input.name, { unique: true, fallback: "character" }),
        summary: input.summary ?? null,
        status: input.status,
        rulesetPolicy: "NEUTRAL",
      },
    );
    const created = await scope.create(this.trackedCharacter, {
      campaignId: params.campaignId,
      assetId: asset.id,
      playerId,
      abilityMethod: input.abilityMethod,
      abilities: input.abilities,
      species: input.species,
      background: input.background,
      classes: input.classes,
      feats: input.feats,
      overrides: input.overrides,
      alignment: input.alignment ?? null,
      age: input.age ?? null,
      height: input.height ?? null,
      weight: input.weight ?? null,
      appearance: input.appearance ?? null,
      personality: input.personality ?? null,
      ideals: input.ideals ?? null,
      bonds: input.bonds ?? null,
      flaws: input.flaws ?? null,
      backstory: input.backstory ?? null,
      gmNotes: input.gmNotes ?? null,
      experience: input.carriedOver?.experience ?? 0,
    });
    const found = await this.requireCharacter(scope.tx, { campaignId: params.campaignId, characterId: created.id });

    const sheet = await this.checkBuild(found.character, null, new Set(PARTS), params.actorId, scope.tx, {
      backgroundEquipment: input.startingEquipment?.background ?? null,
    });

    if (input.startingEquipment) {
      await this.inventory.giveStartingEquipment(scope, {
        found,
        access: await this.accessOf(params.campaignId, params.actorId, scope.tx, false),
        actorId: params.actorId,
        choice: input.startingEquipment,
        backgroundEquipment: sheet.backgroundEquipment,
      });
    }

    if (input.carriedOver) await this.carryOver(scope, found, sheet, input.carriedOver, params);

    return found;
  }

  /** What the new character had before: its items, then coins, hit points and prepared spells as changes of its live state. */
  private async carryOver(
    scope: ActionScope,
    found: CharacterWithAsset,
    sheet: ResolvedCharacter,
    carried: CarriedOverDto,
    params: { actorId: string; campaignId: string },
  ): Promise<void> {
    const access = await this.accessOf(params.campaignId, params.actorId, scope.tx, false);

    if (carried.items.length) {
      await this.inventory.assertMayChange(access, found, scope.tx);
      await this.inventory.takeOver(scope, access, found, carried.items);
    }

    const commands: ChangeCharacterStateDto[] = [
      ...(Object.values(carried.coins).some((amount) => amount > 0) ? [{ action: "COINS" as const, changes: carried.coins }] : []),
      ...(carried.hitPoints === null ? [] : [{ action: "SET_HIT_POINTS" as const, current: carried.hitPoints }]),
      ...(carried.temporaryHitPoints ? [{ action: "SET_TEMP_HIT_POINTS" as const, amount: carried.temporaryHitPoints }] : []),
      ...carried.preparedSpells.map((spell) => ({ action: "PREPARE_SPELL" as const, ...spell, prepared: true })),
    ];
    if (!commands.length) return;

    await this.states.assertMayChange(access, found, null, scope.tx);
    const limits = stateLimitsOf(sheet);
    for (const command of commands) {
      await this.states.apply(scope.tx, found, limits, await this.states.commandOf(command, sheet, access, scope.tx), params.actorId);
    }
  }

  /**
   * Asset fields first, then the character. `merged` names the fields of both that kept a newer
   * value from somebody else. The parts the command sends are checked strictly afterwards.
   */
  async updateCharacter(
    scope: ActionScope,
    params: { found: CharacterWithAsset; actorId: string; command: UpdateCharacterDto; levelUp?: boolean },
  ): Promise<{ record: CharacterWithAsset; merged: string[] }> {
    const { expectedVersion, expectedAssetVersion, name, summary, status, ...fields } = params.command;
    const { character, asset } = params.found;
    const merged: string[] = [];

    if (asset.status === "ARCHIVED") {
      throw new ConflictError("Archived characters cannot be modified", { assetId: asset.id });
    }

    const role = await this.roleOf(character.campaignId, params.actorId, scope.tx);
    const isPlayer = role === "PLAYER";

    if (fields.playerId !== undefined && fields.playerId !== character.playerId) {
      if (isPlayer) {
        throw new ForbiddenError("Only the game master and editors assign characters to players", { reason: "assignPlayer" });
      }

      if (fields.playerId !== null) {
        await this.assertPlayer(character.campaignId, fields.playerId, scope.tx);
      }
    } else {
      delete fields.playerId;
    }

    // Rolled hit points come only through the level-up; a player's build keeps the stored ones, cut back only as far as a lowered
    // level needs (rolls stand for the row's levels after the starting class's first).
    if (isPlayer && !params.levelUp && fields.classes !== undefined) {
      for (const [index, next] of fields.classes.entries()) {
        const stored = character.classes.find((row) => row.key === next.key)?.hitPointRolls ?? [];
        const slots = Math.max(0, index === 0 ? next.level - 1 : next.level);
        const kept = Math.min(stored.length, slots);
        if (
          next.hitPointRolls.length > stored.length ||
          next.hitPointRolls.length < kept ||
          next.hitPointRolls.some((roll, rollIndex) => roll !== stored[rollIndex])
        ) {
          throw new ForbiddenError("Hit points of a level are rolled through the level-up", { reason: "hitPointRolls" });
        }
      }
    }

    if (isPlayer && fields.gmNotes !== undefined) {
      throw new ForbiddenError("Only the game master and editors write GM notes", { reason: "gmNotes" });
    }

    if (name !== undefined || summary !== undefined || status !== undefined) {
      const result = await this.assets.updateMetadata(scope, {
        assetId: asset.id,
        expectedVersion: expectedAssetVersion,
        actorId: params.actorId,
        patch: {
          ...(name !== undefined ? { title: name } : {}),
          ...(summary !== undefined ? { summary } : {}),
          ...(status !== undefined ? { status } : {}),
        },
      });

      merged.push(...result.merged.map((field) => ASSET_FIELD_NAMES[field] ?? field));
    }

    const set = Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined));

    if (Object.keys(set).length > 0) {
      const result = await scope.change(this.trackedCharacter, character.id, () => ({ set, baseVersion: expectedVersion }));
      merged.push(...result.merged);
    }

    const record = await this.requireCharacter(scope.tx, pathOf(params.found));
    const changed = new Set(PARTS.filter((part) => fields[part] !== undefined));

    if (changed.size > 0) {
      const resolved = await this.checkBuild(record.character, character, changed, params.actorId, scope.tx);
      // Players advance only as far as experience or a milestone lets them; the game master always.
      if (isPlayer && fields.classes !== undefined) {
        await this.progress.assertLevelAvailable({
          before: character,
          nextLevel: totalLevelOf(record.character),
          thresholds: resolved.levelThresholds,
          db: scope.tx,
        });
      }
    }

    return { record, merged };
  }

  /**
   * One level more for a character: exactly one class row a level higher (or a new class), the new
   * level's hit points fixed, rolled by the server or typed (rolling only where the campaign allows
   * it). The write is the build's update, so players stay within the level available to them.
   */
  async levelUp(
    scope: ActionScope,
    params: { found: CharacterWithAsset; actorId: string; command: LevelUpDto },
  ): Promise<{ record: CharacterWithAsset; gained: number; classKey: string }> {
    const { character } = params.found;
    const { hitPoints, expectedVersion, expectedAssetVersion } = params.command;
    // Hit points of earlier levels are the stored ones, whatever the request carries; a new class starts without any.
    const classes = params.command.classes.map((row) => ({
      ...row,
      hitPointRolls: character.classes.find((stored) => stored.key === row.key)?.hitPointRolls ?? [],
    }));
    const grown = grownClassOf(character.classes, classes);

    if (!grown) {
      throw new ConflictError("A level-up raises exactly one class by one level", { reason: "notOneLevel" });
    }

    const access = await this.accessOf(character.campaignId, params.actorId, scope.tx, false);
    const resolved = await this.sheets.resolve({ ...character, classes }, { access, db: scope.tx });
    const hitDie = resolved.classHitPoints.find((entry) => entry.key === grown.key);

    if (!hitDie) {
      throw new ConflictError("The class of the new level can't be resolved", { reason: "classUnavailable" });
    }

    const faces = Number(/(\d+)$/.exec(hitDie.hitDie)?.[1] ?? 0);
    const startingRow = grown.index === 0;
    const firstLevel = startingRow && grown.level === 1;

    if (hitPoints.mode !== "FIXED" && !firstLevel) {
      const progression = await this.progress.progressionOf(character.campaignId, scope.tx);
      if (!progression.rollHitPoints) {
        throw new ConflictError("Hit points are not rolled in this campaign", { reason: "rollingDisabled" });
      }
      if (hitPoints.mode === "TYPED" && hitPoints.value > faces) {
        throw new ConflictError("The roll is higher than the hit die", { reason: "rollOutOfRange", faces });
      }
    }

    const gained = hitPoints.mode === "ROLL" ? randomInt(1, faces + 1) : hitPoints.mode === "TYPED" ? hitPoints.value : hitDie.fixed;
    const nextClasses = classes.map((row, index) =>
      index === grown.index && !firstLevel ? { ...row, hitPointRolls: rollsWithNewLevel(row, { startingRow, fixed: hitDie.fixed, gained }) } : row,
    );
    const { record } = await this.updateCharacter(scope, {
      found: params.found,
      actorId: params.actorId,
      command: { classes: nextClasses, expectedVersion, expectedAssetVersion },
      levelUp: true,
    });

    const classAssetId = classes[grown.index]?.classAssetId ?? null;
    scope.emit(
      chronicledEvent(
        CHRONICLED_EVENTS.levelRaised,
        character.campaignId,
        {
          kind: "CHARACTER",
          code: "character.level",
          params: { level: classes.reduce((sum, row) => sum + row.level, 0), classAssetId, classLevel: grown.level },
          subjectAssetId: params.found.asset.id,
          visibility: "PLAYERS",
        },
        { characterId: character.id },
      ),
    );

    return { record, gained: firstLevel ? 0 : gained, classKey: grown.key };
  }

  /**
   * Experience for characters of the campaign: each amount added (never below 0, never beyond the
   * limit), one change per character, so undoing the action takes back exactly what it gave.
   */
  async awardExperience(scope: ActionScope, campaignId: string, command: AwardExperienceDto): Promise<ResponseProgressChangeDto> {
    const characters: ResponseProgressChangeDto["characters"] = [];

    for (const award of command.awards) {
      const found = await this.requireActiveForProgress(scope.tx, campaignId, award.characterId);
      let gained = 0;
      const { row } = await scope.change(this.trackedCharacter, found.character.id, (current) => {
        gained = Math.min(CHARACTER_EXPERIENCE_MAX - current.experience, Math.max(-current.experience, award.amount));
        return { inc: { experience: gained } };
      });
      if (gained !== 0) {
        scope.emit(
          chronicledEvent(
            CHRONICLED_EVENTS.experienceAwarded,
            campaignId,
            {
              kind: "REWARD",
              code: "character.experience",
              params: { amount: gained, total: row.experience },
              subjectAssetId: found.asset.id,
              visibility: "PLAYERS",
            },
            { characterId: row.id },
          ),
        );
      }
      characters.push({ characterId: row.id, experience: row.experience, milestoneLevel: row.milestoneLevel });
    }

    return { characters };
  }

  // ---------------------------------------------------------------------------
  // A prepared character offered with an invitation (`InvitationCharacterSlot` of campaign-invitations)
  // ---------------------------------------------------------------------------

  /** 404 `characterNotFound` unless the campaign's active character; 409 `characterTaken` while it has a player. */
  async assertInvitable(db: AppDatabase, input: { campaignId: string; characterId: string }): Promise<void> {
    const found = await this.repository.findById(db, input.characterId);
    if (!found || found.character.campaignId !== input.campaignId || found.asset.status === "ARCHIVED") {
      throw new NotFoundError("Character not found", { reason: "characterNotFound" });
    }
    if (found.character.playerId) {
      throw new ConflictError("The character has a player", { reason: "characterTaken" });
    }
  }

  /**
   * Gives a prepared character to the member who accepted its invitation, in that action, while it
   * is still the campaign's active character without a player; whether it did.
   */
  async assignInvited(scope: ActionScope, input: { campaignId: string; characterId: string; userId: string }): Promise<boolean> {
    const found = await this.repository.findById(scope.tx, input.characterId);
    if (!found || found.character.campaignId !== input.campaignId || found.asset.status === "ARCHIVED" || found.character.playerId) {
      return false;
    }
    const { row } = await scope.change(this.trackedCharacter, found.character.id, (current) => ({
      // Taken meanwhile under the row's lock: it stays with that player.
      set: { playerId: current.playerId ?? input.userId },
    }));
    return row.playerId === input.userId;
  }

  /** Experience and milestone of a character taken over from an export, as they were there (no chronicle entry). */
  async takeOverProgress(scope: ActionScope, characterId: string, progress: { experience: number; milestoneLevel: number | null }): Promise<void> {
    await scope.change(this.trackedCharacter, characterId, () => ({ set: progress }));
  }

  /** The level released by milestone, for the characters named or every active one of the campaign. */
  async grantMilestone(scope: ActionScope, access: ContentAccess, campaignId: string, command: GrantMilestoneDto): Promise<ResponseProgressChangeDto> {
    const ids =
      command.characterIds ??
      (await this.list(access, { campaignId }, scope.tx)).filter((found) => found.asset.status !== "ARCHIVED").map((found) => found.character.id);
    const characters: ResponseProgressChangeDto["characters"] = [];

    for (const characterId of ids) {
      const found = await this.requireActiveForProgress(scope.tx, campaignId, characterId);
      const { row } = await scope.change(this.trackedCharacter, found.character.id, () => ({ set: { milestoneLevel: command.level } }));
      if (found.character.milestoneLevel !== command.level) {
        scope.emit(
          chronicledEvent(
            CHRONICLED_EVENTS.milestoneReached,
            campaignId,
            {
              kind: "REWARD",
              code: "character.milestone",
              params: { level: command.level },
              subjectAssetId: found.asset.id,
              visibility: "PLAYERS",
            },
            { characterId: row.id },
          ),
        );
      }
      characters.push({ characterId: row.id, experience: row.experience, milestoneLevel: row.milestoneLevel });
    }

    return { characters };
  }

  private async requireActiveForProgress(tx: AppDatabase, campaignId: string, characterId: string): Promise<CharacterWithAsset> {
    const found = await this.requireCharacter(tx, { campaignId, characterId });
    if (found.asset.status === "ARCHIVED") {
      throw new ConflictError("Archived characters cannot be modified", { reason: "characterArchived", characterId });
    }
    return found;
  }

  /** Resolves the character with the changed parts strict, as the writer sees the campaign. */
  private async checkBuild(
    row: CharacterRow,
    previous: CharacterRow | null,
    strict: ReadonlySet<CharacterPart>,
    actorId: string,
    tx: AppDatabase,
    options: { backgroundEquipment?: { optionCode: string; itemChoices: Record<string, string> } | null } = {},
  ): Promise<ResolvedCharacter> {
    const access = await this.accessOf(row.campaignId, actorId, tx, false);
    return this.sheets.resolve(row, { access, db: tx, strict, previous, backgroundEquipment: options.backgroundEquipment ?? null });
  }

  /**
   * The writer's access to the campaign's content, built inside the transaction. A member's role
   * decides the view; somebody without one got past the route's check as an administrator.
   */
  private async accessOf(campaignId: string, actorId: string, db: AppDatabase, isAdmin: boolean): Promise<ContentAccess> {
    const role = await this.roleOf(campaignId, actorId, db);
    const rulesetId = await this.campaignAccess.findRulesetId(campaignId, db);

    if (!rulesetId) throw new NotFoundError("Campaign not found");

    const admin = isAdmin || role === null;
    const viewer: ContentViewer = {
      actorId,
      isAdmin: admin,
      campaignId,
      rulesetId,
      campaignRole: role,
      view: contentViewOf({ isAdmin: admin, campaignRole: role }),
    };

    return this.assets.accessFor(viewer, db);
  }

  private async roleOf(campaignId: string, actorId: string, db: AppDatabase): Promise<CampaignRole | null> {
    return campaignRoleOf(await this.campaignAccess.findCampaignRole(campaignId, actorId, db));
  }

  /** A character belongs to a player of the campaign (409 `notPlayer` otherwise). */
  private async assertPlayer(campaignId: string, playerId: string, db: AppDatabase): Promise<void> {
    if ((await this.roleOf(campaignId, playerId, db)) !== "PLAYER") {
      throw new ConflictError("Characters belong to players of the campaign", { reason: "notPlayer", playerId });
    }
  }

  // ---------------------------------------------------------------------------
  // Content kernel
  // ---------------------------------------------------------------------------

  /** What a character is built of, so none of it can be archived while the character uses it. */
  async listContentReferences(asset: AssetRow, db: AppDatabase): Promise<ContentReference[]> {
    const found = await this.repository.findByAssetId(db, asset.id);

    return sourcesOf(found?.character ?? null).map((source) => ({
      assetId: source.assetId,
      path: source.path.map(String),
      kind: source.type,
    }));
  }

  /**
   * The check at the end of every action that touched a character (see
   * `ContentTypeDefinition.verify`): what it is built of is content the campaign may use.
   */
  async verifyContent(asset: AssetRow, db: AppDatabase): Promise<void> {
    const found = await this.repository.findByAssetId(db, asset.id);

    if (!found) return;

    const sources = sourcesOf(found.character);
    const { missing, issues } = await this.assets.collectReferenceIssues(
      db,
      {
        assetId: asset.id,
        campaignId: found.character.campaignId,
      },
      sources.map((source) => ({ assetId: source.assetId, path: source.path.map(String), assetTypes: [source.type] })),
    );

    if (missing.length > 0) {
      throw new NotFoundError("Content not found", { issues: missing });
    }

    if (issues.length > 0) {
      throw new ConflictError("The character uses content the campaign can't use", { issues });
    }
  }
}

const pathOf = (found: CharacterWithAsset): CharacterPath => ({
  campaignId: found.character.campaignId,
  characterId: found.character.id,
});

/** Whose items a stored character's sheet counts: its own asset's. */
function ownerOf(found: CharacterWithAsset): { campaignId: string; assetId: string } {
  return { campaignId: found.character.campaignId, assetId: found.asset.id };
}
