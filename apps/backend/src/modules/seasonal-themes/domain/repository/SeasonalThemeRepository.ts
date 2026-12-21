import type { AppDatabase } from "#core/db/pool";
import {
  type SeasonalThemeSettingsRow,
  seasonalThemeSettings,
} from "#src/modules/seasonal-themes/domain/entities/SeasonalThemeTable";

export class SeasonalThemeRepository {
  async find(db: AppDatabase): Promise<SeasonalThemeSettingsRow | null> {
    const [row] = await db.select().from(seasonalThemeSettings).limit(1);

    return row ?? null;
  }

  async updateOrCreate(
    db: AppDatabase,
    values: Pick<SeasonalThemeSettingsRow, "theme" | "mode" | "startsAt" | "endsAt" | "updatedBy">,
  ): Promise<SeasonalThemeSettingsRow> {
    const now = new Date();
    const [row] = await db
      .insert(seasonalThemeSettings)
      .values({ id: 1, ...values, updatedAt: now })
      .onConflictDoUpdate({ target: seasonalThemeSettings.id, set: { ...values, updatedAt: now } })
      .returning();

    return row!;
  }
}
