import { z } from "zod";

import {
  SEASONAL_THEME_MODES,
  SEASONAL_THEMES,
} from "#src/modules/seasonal-themes/domain/entities/SeasonalThemeTable";

export const SeasonalThemeBaseSchema = z.strictObject({
  theme: z.enum(SEASONAL_THEMES),
  mode: z.enum(SEASONAL_THEME_MODES),
  /** Only for `WINDOW`, before `endsAt`. */
  startsAt: z.date().nullable(),
  endsAt: z.date().nullable(),
});
