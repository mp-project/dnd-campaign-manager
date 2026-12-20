import type { CacheStore } from "#core/cache/index";
import type { AppDatabase } from "#core/db/pool";
import { withParsedCommands } from "#core/error/parsedCommands";
import { LOG_EVENTS } from "#core/log/catalog/index";
import { logEvent } from "#core/log/events/index";
import {
  type SetSeasonalThemeDto,
  SetSeasonalThemeSchema,
} from "#src/modules/seasonal-themes/domain/dto/SetSeasonalThemeDto";
import type { SeasonalThemeSettingsRow } from "#src/modules/seasonal-themes/domain/entities/SeasonalThemeTable";
import type { SeasonalThemeRepository } from "#src/modules/seasonal-themes/domain/repository/SeasonalThemeRepository";

/**
 * Every page load and window focus of every visitor asks (browsers revalidate, unchanged answers are
 * a 304), so the row is kept a minute in the cache store; a change drops it at once.
 */
const SETTING_CACHE_TTL_SECONDS = 60;
const SETTING_CACHE_KEY = "seasonal-themes:setting";

type CachedSetting = {
  setting: (Pick<SeasonalThemeSettingsRow, "theme" | "mode"> & { startsAt: string | null; endsAt: string | null }) | null;
};

/** The seasonal decoration of the whole site: set by the admin website through the kernel. */
export class SeasonalThemeService {
  constructor(
    public readonly db: AppDatabase,
    public readonly repository: SeasonalThemeRepository,
    private readonly cache: CacheStore,
  ) {}

  /** The decoration shown at `now`, or null. */
  async findShown(now: Date): Promise<SeasonalThemeSettingsRow["theme"] | null> {
    const { setting } = await this.findCached();

    if (!setting || setting.mode === "OFF") {
      return null;
    }

    if (setting.mode === "ON") {
      return setting.theme;
    }

    const inWindow =
      setting.startsAt !== null &&
      setting.endsAt !== null &&
      new Date(setting.startsAt) <= now &&
      now < new Date(setting.endsAt);

    return inWindow ? setting.theme : null;
  }

  /** The stored setting as the admin website shows it; null before anyone set one. */
  async findSetting(): Promise<SeasonalThemeSettingsRow | null> {
    return this.repository.find(this.db);
  }

  /**
   * Sets the decoration for everybody (`actorId`: the administrator). Refuses a window without
   * both ends in order with a `ValidationError`. Takes effect in every process at once; open pages
   * see it on their next window focus.
   */
  async setTheme(input: SetSeasonalThemeDto, actorId: string | null): Promise<SeasonalThemeSettingsRow> {
    const values = await withParsedCommands(async () => SetSeasonalThemeSchema.parse(input));
    const row = await this.repository.updateOrCreate(this.db, { ...values, updatedBy: actorId });

    await this.cache.delete(SETTING_CACHE_KEY);
    logEvent(LOG_EVENTS.seasonalTheme.changed, {
      theme: row.theme,
      mode: row.mode,
      startsAt: row.startsAt?.toISOString() ?? null,
      endsAt: row.endsAt?.toISOString() ?? null,
    });

    return row;
  }

  private async findCached(): Promise<CachedSetting> {
    const cached = await this.cache.get<CachedSetting>(SETTING_CACHE_KEY);

    if (cached) {
      return cached;
    }

    const row = await this.repository.find(this.db);
    const value: CachedSetting = {
      setting: row
        ? {
            theme: row.theme,
            mode: row.mode,
            startsAt: row.startsAt?.toISOString() ?? null,
            endsAt: row.endsAt?.toISOString() ?? null,
          }
        : null,
    };

    await this.cache.set(SETTING_CACHE_KEY, value, { ttlSeconds: SETTING_CACHE_TTL_SECONDS });

    return value;
  }
}
