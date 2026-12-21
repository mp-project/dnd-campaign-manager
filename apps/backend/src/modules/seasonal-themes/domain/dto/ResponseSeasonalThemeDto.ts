import { z } from "zod";

import { SeasonalThemeBaseSchema } from "#src/modules/seasonal-themes/domain/dto/BaseSeasonalThemeDto";

/** The decoration shown right now; null when none is. Nothing about modes or dates. */
export const ResponseSeasonalThemeSchema = z.strictObject({
  theme: SeasonalThemeBaseSchema.shape.theme.nullable(),
});

export type ResponseSeasonalThemeDto = z.infer<typeof ResponseSeasonalThemeSchema>;
