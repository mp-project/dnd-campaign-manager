import type { ContentLanguage } from "#core/content/language";
import { findPgErrorCode } from "#core/db/findPgErrorCode";
import type { AppDatabase } from "#core/db/pool";
import { campaignRoleOf } from "#core/content/viewer";
import { VersionConflictError } from "#core/error/http/index";
import type { ActionScope } from "#core/history/types";
import type { CampaignsModuleDependencies } from "#src/modules/campaigns/index";
import type { CampaignSettingsRow } from "#src/modules/campaign-settings/domain/entities/CampaignSettingsTable";
import {
  type ResponseCampaignSettingsDto,
  toCampaignSettingsResponse,
} from "#src/modules/campaign-settings/domain/dto/ResponseCampaignSettingsDto";
import { contentFilterOf } from "#src/modules/campaign-settings/domain/ContentFilter";
import { type Party, partyOf } from "#src/modules/campaign-settings/domain/Party";
import { type Progression, progressionOf } from "#src/modules/campaign-settings/domain/Progression";
import { type PlayerRights, playerRightsOf } from "#src/modules/campaign-settings/domain/PlayerRights";
import { type ReputationSettings, reputationSettingsOf } from "#src/modules/campaign-settings/domain/ReputationSettings";
import { CampaignSettingsRepository } from "#src/modules/campaign-settings/domain/repository/CampaignSettingsRepository";
import { createTrackedCampaignSettings } from "#src/modules/campaign-settings/history/TrackedCampaignSettings";

/** The sent parts of a section; parts left out (undefined) keep their stored value. */
export function sentParts<T extends object>(parts: T): { [K in keyof T]?: Exclude<T[K], undefined> } {
  return Object.fromEntries(Object.entries(parts).filter(([, value]) => value !== undefined)) as {
    [K in keyof T]?: Exclude<T[K], undefined>;
  };
}

/** Shared logic of the settings use cases: the row of a campaign and its history rules. */
export class CampaignSettingsService {
  readonly trackedSettings;

  constructor(
    public readonly db: AppDatabase,
    public readonly repository: CampaignSettingsRepository,
    public readonly campaigns: CampaignsModuleDependencies,
  ) {
    this.trackedSettings = createTrackedCampaignSettings({
      resolveRole: async (campaignId, actorId, db) =>
        campaignRoleOf(await this.campaigns.access.findCampaignRole(campaignId, actorId, db)),
      assertCampaignWritable: (campaignId, db) => this.campaigns.service.assertWritable(campaignId, db),
    });
  }

  /**
   * Writes one section of the settings in the action: the first write stores the row
   * (`expectedVersion` 0), later ones need the current version (412 otherwise). An archived campaign
   * is read-only (409); the campaign is share-locked, so an archiving at the same time waits.
   */
  async writeSection(
    scope: ActionScope,
    input: {
      campaignId: string;
      expectedVersion: number;
      section: (stored: CampaignSettingsRow | null) => Partial<Pick<CampaignSettingsRow, "tableRules" | "playerRights" | "units" | "contentFilter" | "reputation" | "party" | "progression" | "gameTable">>;
    },
  ): Promise<CampaignSettingsRow> {
    // The first write creates the row, which no guard sees: check (and lock) the campaign here; the
    // history guard does it for every later change, undo and restore included.
    await this.campaigns.service.assertWritable(input.campaignId, scope.tx);
    const current = await this.repository.findByCampaign(scope.tx, input.campaignId);

    if (!current) {
      if (input.expectedVersion !== 0) {
        throw new VersionConflictError("Campaign settings version mismatch", { currentVersion: 0 });
      }

      return scope
        .create(this.trackedSettings, { campaignId: input.campaignId, ...input.section(null) })
        .catch((error: unknown) => {
          // Another first change stored the settings meanwhile: this one was based on version 0.
          if (findPgErrorCode(error) === "23505") {
            throw new VersionConflictError("Campaign settings version mismatch", undefined, { cause: error });
          }
          throw error;
        });
    }

    const { row } = await scope.change(this.trackedSettings, current.id, (stored) => ({
      set: input.section(stored),
      baseVersion: input.expectedVersion,
    }));

    return row;
  }

  /** The settings as answered; content lists start with the owner's language while nothing else was chosen. */
  async respond(campaignId: string, row: CampaignSettingsRow | null, db: AppDatabase): Promise<ResponseCampaignSettingsDto> {
    return toCampaignSettingsResponse(campaignId, row, await this.campaigns.service.ownerLanguageOf(campaignId, db));
  }

  /** The language the campaign's content is shown and written in: the chosen one, else its owner's. */
  async contentLanguageOf(campaignId: string, db: AppDatabase = this.db): Promise<ContentLanguage | null> {
    const [row, start] = await Promise.all([
      this.repository.findByCampaign(db, campaignId),
      this.campaigns.service.ownerLanguageOf(campaignId, db),
    ]);

    return contentFilterOf(row?.contentFilter, start).language;
  }

  /** The player rights of a campaign, for modules that check one (defaults while nothing is stored). */
  async playerRights(campaignId: string, db: AppDatabase = this.db): Promise<PlayerRights> {
    return playerRightsOf((await this.repository.findByCampaign(db, campaignId))?.playerRights);
  }

  /** Whether the campaign keeps the group's reputation (off while nothing is stored). */
  async reputation(campaignId: string, db: AppDatabase = this.db): Promise<ReputationSettings> {
    return reputationSettingsOf((await this.repository.findByCampaign(db, campaignId))?.reputation);
  }

  /** The group encounters are planned for (4 characters of level 1 while nothing is stored). */
  /** How the campaign's characters advance (experience or milestones, rolled hit points). */
  async progression(campaignId: string, db: AppDatabase = this.db): Promise<Progression> {
    return progressionOf((await this.repository.findByCampaign(db, campaignId))?.progression);
  }

  async party(campaignId: string, db: AppDatabase = this.db): Promise<Party> {
    return partyOf((await this.repository.findByCampaign(db, campaignId))?.party);
  }
}
