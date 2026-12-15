import type { PublicService } from "#core/app/publicService";
import type { CampaignAccessPort } from "#core/campaign/campaignAccess";
import { editRoutePrefix } from "#core/content/editRoutes";
import { campaignRoleOf } from "#core/content/viewer";
import type { AppDatabase, TransactionManager } from "#core/db/pool";
import { ConflictError, NotFoundError } from "#core/error/http/index";
import type { ActionScope } from "#core/history/types";
import type { AssetUsageItemDto } from "#src/modules/asset-links/index";
import {
  assetContentWriter,
  type AssetRow,
  type AssetsService,
  type ContentAccess,
  type ContentWriter,
  slugify,
} from "#src/modules/assets/index";
import type { TrackRow } from "#src/modules/audio/domain/dto/AudioTrackDto";
import type { CreatePlaylistDto } from "#src/modules/audio/domain/dto/CreatePlaylistDto";
import type { CreateSoundDto } from "#src/modules/audio/domain/dto/CreateSoundDto";
import type { RequestPlaylistsQueryDto, RequestSoundsQueryDto } from "#src/modules/audio/domain/dto/RequestAudioDto";
import { type ResponsePlaylistDto, toPlaylistResponse } from "#src/modules/audio/domain/dto/ResponsePlaylistDto";
import { type ResponseSoundDto, toSoundResponse } from "#src/modules/audio/domain/dto/ResponseSoundDto";
import type { UpdatePlaylistDto } from "#src/modules/audio/domain/dto/UpdatePlaylistDto";
import type { UpdateSoundDto } from "#src/modules/audio/domain/dto/UpdateSoundDto";
import type { SOUND_KINDS } from "#src/modules/audio/domain/entities/AudioTables";
import type { PlaylistsRepository, PlaylistWithAsset } from "#src/modules/audio/domain/repository/PlaylistsRepository";
import type { SoundsRepository, SoundWithAsset } from "#src/modules/audio/domain/repository/SoundsRepository";
import {
  createTrackedPlaylist,
  createTrackedSound,
  type TrackedPlaylist,
  type TrackedSound,
} from "#src/modules/audio/history/TrackedAudio";
import type { MediaModuleDependencies } from "#src/modules/media/index";

const PLAYLIST_NOT_FOUND = "Playlist not found";
const SOUND_NOT_FOUND = "Sound not found";

/** Fields of the asset that playlists and sounds show as their own, by their name in the DTOs. */
const ASSET_FIELDS = { name: "title", summary: "summary", status: "status" } as const;
const ASSET_FIELD_NAMES: Record<string, string> = { title: "name" };

type SoundKind = (typeof SOUND_KINDS)[number];

/** A field naming a playlist or sounds, with the path its issues go to. */
type NamedAudio = { assetId: string; path: (string | number)[] };

/**
 * Content of another module whose fields name a playlist or sound (`assetId` of that content), with
 * the usage type it shows as (`<asset type>_<field>`, e.g. `STORYLINE_SECTION_PLAYLIST`).
 */
type MusicUsage = { assetId: string; type: string };

/** Lists the content of one module naming the asset (playlist or sound) in a music field. */
type MusicUsageSource = (db: AppDatabase, input: { campaignId: string; assetId: string }) => Promise<MusicUsage[]>;

/** The types of playlists for the shared write use cases (`CreateContentUseCase` …). */
export type PlaylistContent = {
  path: { campaignId: string; playlistId: string };
  found: PlaylistWithAsset;
  record: PlaylistWithAsset;
  create: CreatePlaylistDto;
  update: UpdatePlaylistDto;
};

export type SoundContent = {
  path: { campaignId: string; soundId: string };
  found: SoundWithAsset;
  record: SoundWithAsset;
  create: CreateSoundDto;
  update: UpdateSoundDto;
};

/**
 * Music and sounds of a campaign: playlists (`PLAYLIST`) and sounds (`SOUND`, ambience or effect),
 * each an asset of the game master's (`STORY`, never shared yet: only the game master's device
 * plays them). The asset holds name, summary and status; the files are its `TRACK` media
 * assignments. Other modules name playlists and sounds in their fields and check them here.
 */
export class AudioService {
  private readonly usageSources: MusicUsageSource[] = [];
  public readonly trackedPlaylist: TrackedPlaylist;
  public readonly trackedSound: TrackedSound;
  public readonly playlistWriter: ContentWriter<PlaylistContent>;
  public readonly soundWriter: ContentWriter<SoundContent>;

  constructor(
    public readonly db: AppDatabase,
    public readonly transactionManager: TransactionManager,
    public readonly repository: { playlists: PlaylistsRepository; sounds: SoundsRepository },
    public readonly assets: PublicService<AssetsService>,
    private readonly media: MediaModuleDependencies["service"],
    campaignAccess: CampaignAccessPort,
  ) {
    const deps = {
      resolveRole: async (campaignId: string, actorId: string, tx: AppDatabase) =>
        campaignRoleOf(await campaignAccess.findCampaignRole(campaignId, actorId, tx)),
      assertChangeable: async (assetId: string, tx: AppDatabase) => {
        const asset = await assets.requireAsset(tx, assetId);

        if (asset.status === "ARCHIVED") {
          throw new ConflictError("Archived content cannot be modified", { assetId: asset.id });
        }
      },
    };

    this.trackedPlaylist = createTrackedPlaylist(deps);
    this.trackedSound = createTrackedSound(deps);
    this.playlistWriter = assetContentWriter<PlaylistContent>(assets, {
      requireForWrite: (db, path) => this.requireCampaignPlaylist(db, path),
      create: (scope, owner, command) => this.createPlaylist(scope, owner, command),
      update: (scope, change) => this.updatePlaylist(scope, change),
      reload: (db, found) => this.requirePlaylist(db, found.playlist.id),
    });
    this.soundWriter = assetContentWriter<SoundContent>(assets, {
      requireForWrite: (db, path) => this.requireCampaignSound(db, path),
      create: (scope, owner, command) => this.createSound(scope, owner, command),
      update: (scope, change) => this.updateSound(scope, change),
      reload: (db, found) => this.requireSound(db, found.sound.id),
    });
  }

  // ---------------------------------------------------------------------------
  // Reading
  // ---------------------------------------------------------------------------

  async requirePlaylist(db: AppDatabase, playlistId: string): Promise<PlaylistWithAsset> {
    const found = await this.repository.playlists.findById(db, playlistId);

    if (!found) throw new NotFoundError(PLAYLIST_NOT_FOUND);

    return found;
  }

  async requireSound(db: AppDatabase, soundId: string): Promise<SoundWithAsset> {
    const found = await this.repository.sounds.findById(db, soundId);

    if (!found) throw new NotFoundError(SOUND_NOT_FOUND);

    return found;
  }

  /** A playlist of the campaign; those of other campaigns are 404. */
  async requireCampaignPlaylist(
    db: AppDatabase,
    path: { campaignId: string; playlistId: string },
  ): Promise<PlaylistWithAsset> {
    const found = await this.requirePlaylist(db, path.playlistId);

    if (found.playlist.campaignId !== path.campaignId) throw new NotFoundError(PLAYLIST_NOT_FOUND);

    return found;
  }

  async requireCampaignSound(db: AppDatabase, path: { campaignId: string; soundId: string }): Promise<SoundWithAsset> {
    const found = await this.requireSound(db, path.soundId);

    if (found.sound.campaignId !== path.campaignId) throw new NotFoundError(SOUND_NOT_FOUND);

    return found;
  }

  async requireReadablePlaylist(
    access: ContentAccess,
    path: { campaignId: string; playlistId: string },
    db: AppDatabase = this.db,
  ): Promise<PlaylistWithAsset> {
    const found = await this.requireCampaignPlaylist(db, path);

    await access.require("MANAGE", found.asset, PLAYLIST_NOT_FOUND, db);

    return found;
  }

  async requireReadableSound(
    access: ContentAccess,
    path: { campaignId: string; soundId: string },
    db: AppDatabase = this.db,
  ): Promise<SoundWithAsset> {
    const found = await this.requireCampaignSound(db, path);

    await access.require("MANAGE", found.asset, SOUND_NOT_FOUND, db);

    return found;
  }

  /** The playlists of the campaign (`archived`: the archived ones instead), by name. */
  async listPlaylists(
    access: ContentAccess,
    input: { campaignId: string } & RequestPlaylistsQueryDto,
    db: AppDatabase = this.db,
  ): Promise<PlaylistWithAsset[]> {
    return this.repository.playlists.list(db, {
      campaignId: input.campaignId,
      assetIds: input.assetId ? [input.assetId] : undefined,
      where: access.listWhere("MANAGE", { status: input.archived ? "ARCHIVED" : undefined }, db),
    });
  }

  async listSounds(
    access: ContentAccess,
    input: { campaignId: string } & RequestSoundsQueryDto,
    db: AppDatabase = this.db,
  ): Promise<SoundWithAsset[]> {
    return this.repository.sounds.list(db, {
      campaignId: input.campaignId,
      assetIds: input.assetId ? [input.assetId] : undefined,
      kinds: input.kind,
      where: access.listWhere("MANAGE", { status: input.archived ? "ARCHIVED" : undefined }, db),
    });
  }

  /** The tracks of these assets by asset id, in playing order. */
  async tracksOf(assetIds: readonly string[], db: AppDatabase = this.db): Promise<Map<string, TrackRow[]>> {
    return this.media.listTracksOf(assetIds, db);
  }

  async toPlaylistResponse(found: PlaylistWithAsset, db: AppDatabase): Promise<ResponsePlaylistDto> {
    return toPlaylistResponse(found, (await this.tracksOf([found.asset.id], db)).get(found.asset.id) ?? []);
  }

  async toSoundResponse(found: SoundWithAsset, db: AppDatabase): Promise<ResponseSoundDto> {
    return toSoundResponse(found, (await this.tracksOf([found.asset.id], db)).get(found.asset.id) ?? []);
  }

  async findPlaylistEditRoutes(
    input: { campaignId: string | null; assetIds: readonly string[] },
    db: AppDatabase,
  ): Promise<Map<string, string>> {
    if (input.campaignId === null) return new Map();

    const ids = await this.repository.playlists.findIdsByAssetIds(db, input.assetIds);

    return new Map([...ids].map(([assetId, id]) => [assetId, `${editRoutePrefix(input.campaignId)}/playlists/${id}`]));
  }

  async findSoundEditRoutes(
    input: { campaignId: string | null; assetIds: readonly string[] },
    db: AppDatabase,
  ): Promise<Map<string, string>> {
    if (input.campaignId === null) return new Map();

    const ids = await this.repository.sounds.findIdsByAssetIds(db, input.assetIds);

    return new Map([...ids].map(([assetId, id]) => [assetId, `${editRoutePrefix(input.campaignId)}/sounds/${id}`]));
  }

  // ---------------------------------------------------------------------------
  // Port for other modules: fields naming music
  // ---------------------------------------------------------------------------

  /** A module whose fields name playlists or sounds reports where ("Kommt vor in" of the music). */
  registerMusicUsage(source: MusicUsageSource): void {
    this.usageSources.push(source);
  }

  /**
   * The usages of a playlist or sound in other modules' fields, as items of the asset's usages
   * (`typedUsages`), each with its content's edit route; nothing for other assets.
   */
  async listMusicUsages(input: { campaignId: string; assetId: string }, db: AppDatabase): Promise<AssetUsageItemDto[]> {
    const own = (await this.assets.findMany([input.assetId], db)).get(input.assetId);

    if (!own || (own.assetType !== "PLAYLIST" && own.assetType !== "SOUND")) return [];

    const usages = (await Promise.all(this.usageSources.map((source) => source(db, input)))).flat();
    const named = await this.assets.findMany(
      usages.map((usage) => usage.assetId),
      db,
    );
    const routes = new Map<string, string>();

    for (const assetType of new Set([...named.values()].map((asset) => asset.assetType))) {
      const build = this.assets.getContentType(assetType)?.editRoutes;
      const ids = [...named.values()].filter((asset) => asset.assetType === assetType).map((asset) => asset.id);

      for (const [assetId, route] of build ? await build({ campaignId: input.campaignId, assetIds: ids }, db) : []) {
        routes.set(assetId, route);
      }
    }

    return usages.flatMap((usage) => {
      const asset = named.get(usage.assetId);

      return asset
        ? [
            {
              id: `${usage.type}:${asset.id}`,
              type: usage.type,
              label: asset.title,
              assetId: asset.id,
              assetType: asset.assetType,
              editRoute: routes.get(asset.id) ?? null,
            },
          ]
        : [];
    });
  }

  /**
   * The music fields of a write (a scene's, storyline's, place's or encounter's): a playlist or
   * sounds named anew must be content of that type in the campaign that isn't archived; with `kind`
   * sounds of that kind only (ambience). Values already stored stay unchecked, so archiving a
   * playlist later stays possible and the field keeps naming it (no reference). Issues at the
   * field's path (sounds with their index): `REFERENCE_MISSING`, `REFERENCE_ARCHIVED`, `SOUND_KIND`.
   */
  async assertMusicFields(
    db: AppDatabase,
    campaignId: string,
    fields: {
      playlist?: { next: string | null | undefined; stored?: string | null | undefined; path: string };
      sounds?: {
        next: readonly string[] | undefined;
        stored?: readonly string[] | undefined;
        path: string;
        kind?: SoundKind | undefined;
      };
    },
  ): Promise<void> {
    const named: (NamedAudio & { type: "PLAYLIST" | "SOUND"; kind?: SoundKind | undefined })[] = [];
    const { playlist, sounds } = fields;

    if (playlist?.next && playlist.next !== playlist.stored) {
      named.push({ assetId: playlist.next, path: [playlist.path], type: "PLAYLIST" });
    }
    if (sounds?.next) {
      const stored = new Set(sounds.stored ?? []);

      sounds.next.forEach((assetId, index) => {
        if (!stored.has(assetId)) named.push({ assetId, path: [sounds.path, index], type: "SOUND", kind: sounds.kind });
      });
    }
    if (named.length === 0) return;

    const ids = named.map((item) => item.assetId);
    const [found, soundRows] = await Promise.all([
      this.assets.findMany(ids, db),
      this.repository.sounds.findByAssetIds(db, ids),
    ]);
    const issues = named.flatMap(({ assetId, path, type, kind }) => {
      const asset: AssetRow | undefined = found.get(assetId);

      if (!asset || asset.campaignId !== campaignId || asset.assetType !== type) {
        return [{ path, code: "REFERENCE_MISSING", message: "The content doesn't exist" }];
      }
      if (asset.status === "ARCHIVED") {
        return [{ path, code: "REFERENCE_ARCHIVED", message: "The content is archived" }];
      }
      if (kind && soundRows.get(assetId)?.sound.kind !== kind) {
        return [{ path, code: "SOUND_KIND", message: `Only sounds of the kind ${kind} fit here` }];
      }
      return [];
    });

    if (issues.length > 0) {
      throw new ConflictError("The content names music it can't name", { issues });
    }
  }

  // ---------------------------------------------------------------------------
  // Writing
  // ---------------------------------------------------------------------------

  async createPlaylist(
    scope: ActionScope,
    params: { actorId: string; campaignId: string },
    input: CreatePlaylistDto,
  ): Promise<PlaylistWithAsset> {
    const asset = await this.createAsset(scope, params, "PLAYLIST", input, "playlist");
    const created = await scope.create(this.trackedPlaylist, {
      campaignId: params.campaignId,
      assetId: asset.id,
      mood: input.mood,
    });

    return this.requirePlaylist(scope.tx, created.id);
  }

  async createSound(
    scope: ActionScope,
    params: { actorId: string; campaignId: string },
    input: CreateSoundDto,
  ): Promise<SoundWithAsset> {
    const asset = await this.createAsset(scope, params, "SOUND", input, "sound");
    const created = await scope.create(this.trackedSound, {
      campaignId: params.campaignId,
      assetId: asset.id,
      kind: input.kind,
      volume: input.volume,
      // Ambience runs as a backdrop until stopped; an effect plays once.
      loop: input.loop ?? input.kind === "AMBIENCE",
    });

    return this.requireSound(scope.tx, created.id);
  }

  async updatePlaylist(
    scope: ActionScope,
    params: { found: PlaylistWithAsset; actorId: string; command: UpdatePlaylistDto },
  ): Promise<{ record: PlaylistWithAsset; merged: string[] }> {
    const { found } = params;
    const merged = await this.updateContent(scope, params.actorId, found.asset, params.command, (set, baseVersion) =>
      scope.change(this.trackedPlaylist, found.playlist.id, async () => ({ set, baseVersion })),
    );

    return { record: await this.requirePlaylist(scope.tx, found.playlist.id), merged };
  }

  async updateSound(
    scope: ActionScope,
    params: { found: SoundWithAsset; actorId: string; command: UpdateSoundDto },
  ): Promise<{ record: SoundWithAsset; merged: string[] }> {
    const { found } = params;

    // Ambience fields (scenes, places) take only ambience: a sound they name stays ambience.
    if (params.command.kind === "EFFECT" && found.sound.kind === "AMBIENCE") {
      const usages = (await this.listMusicUsages({ campaignId: found.sound.campaignId, assetId: found.asset.id }, scope.tx)).filter((usage) =>
        usage.type.endsWith("_AMBIENCE"),
      );

      if (usages.length > 0) {
        throw new ConflictError("The sound is named as ambience", { reason: "soundInUse", blockingUsages: usages, hiddenUsages: 0 });
      }
    }

    const merged = await this.updateContent(scope, params.actorId, found.asset, params.command, (set, baseVersion) =>
      scope.change(this.trackedSound, found.sound.id, async () => ({ set, baseVersion })),
    );

    return { record: await this.requireSound(scope.tx, found.sound.id), merged };
  }

  private async createAsset(
    scope: ActionScope,
    params: { actorId: string; campaignId: string },
    assetType: "PLAYLIST" | "SOUND",
    input: { name: string; summary?: string | null | undefined; status: "DRAFT" | "ACTIVE" },
    fallback: string,
  ): Promise<AssetRow> {
    const { asset } = await this.assets.createBase(
      scope,
      { actorId: params.actorId, campaignId: params.campaignId },
      {
        assetType,
        title: input.name,
        slug: slugify(input.name, { unique: true, fallback }),
        summary: input.summary ?? null,
        status: input.status,
        releasedToPlayers: false,
        rulesetPolicy: "NEUTRAL",
      },
    );

    return asset;
  }

  /**
   * Asset fields first, then the content row (`change`). Returns the fields of both that kept a
   * newer value from somebody else.
   */
  private async updateContent(
    scope: ActionScope,
    actorId: string,
    asset: AssetRow,
    command: { expectedVersion: number; expectedAssetVersion: number } & Record<string, unknown>,
    change: (set: Record<string, unknown>, baseVersion: number) => Promise<{ merged: string[] }>,
  ): Promise<string[]> {
    const { expectedVersion, expectedAssetVersion, ...fields } = command;
    const merged: string[] = [];

    if (asset.status === "ARCHIVED") {
      throw new ConflictError("Archived content cannot be modified", { assetId: asset.id });
    }

    const assetPatch = Object.fromEntries(
      Object.entries(ASSET_FIELDS)
        .filter(([key]) => fields[key] !== undefined)
        .map(([key, column]) => [column, fields[key]]),
    );

    if (Object.keys(assetPatch).length > 0) {
      const result = await this.assets.updateMetadata(scope, {
        assetId: asset.id,
        expectedVersion: expectedAssetVersion,
        actorId,
        patch: assetPatch,
      });

      merged.push(...result.merged.map((field) => ASSET_FIELD_NAMES[field] ?? field));
    }

    const set = Object.fromEntries(
      Object.entries(fields).filter(([key, value]) => value !== undefined && !(key in ASSET_FIELDS)),
    );

    if (Object.keys(set).length > 0) {
      merged.push(...(await change(set, expectedVersion)).merged);
    }

    return merged;
  }
}
