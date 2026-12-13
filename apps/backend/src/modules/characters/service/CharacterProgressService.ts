import type { AppDatabase } from "#core/db/pool";
import { ForbiddenError } from "#core/error/http/index";
import type { CampaignSettingsModuleDependencies } from "#src/modules/campaign-settings/index";
import { type LevelProgress, levelProgressOf, type LevelThreshold } from "#src/modules/characters/domain/LevelProgress";

type ProgressRow = { campaignId: string; experience: number; milestoneLevel: number | null; classes: readonly { level: number }[] };

export const totalLevelOf = (row: { classes: readonly { level: number }[] }) => row.classes.reduce((sum, entry) => sum + entry.level, 0);

/**
 * How far a character may advance in its campaign (experience or milestones, the campaign's
 * setting). Players raise their own character's level only up to what is available; game master,
 * editors and administrators always.
 */
export class CharacterProgressService {
  constructor(private readonly settings: CampaignSettingsModuleDependencies["service"]) {}

  progressionOf(campaignId: string, db: AppDatabase) {
    return this.settings.progression(campaignId, db);
  }

  async progressOf(row: ProgressRow, thresholds: readonly LevelThreshold[], db: AppDatabase, level = totalLevelOf(row)): Promise<LevelProgress> {
    const progression = await this.settings.progression(row.campaignId, db);
    return levelProgressOf({ ...progression, experience: row.experience, milestoneLevel: row.milestoneLevel, level, thresholds });
  }

  /**
   * A player's write raising the character's level beyond what is available is 403 `levelNotAvailable`
   * (lowering is always allowed; the level a character has stays its own).
   */
  async assertLevelAvailable(input: {
    before: ProgressRow;
    nextLevel: number;
    thresholds: readonly LevelThreshold[];
    db: AppDatabase;
  }): Promise<void> {
    const before = totalLevelOf(input.before);
    if (input.nextLevel <= before) return;
    const progress = await this.progressOf(input.before, input.thresholds, input.db, before);
    if (input.nextLevel > progress.availableLevel) {
      throw new ForbiddenError("The character hasn't reached that level yet", {
        reason: "levelNotAvailable",
        availableLevel: progress.availableLevel,
      });
    }
  }
}
