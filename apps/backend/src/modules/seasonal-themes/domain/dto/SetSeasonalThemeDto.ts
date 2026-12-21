import type { z } from "zod";

import { SeasonalThemeBaseSchema } from "#src/modules/seasonal-themes/domain/dto/BaseSeasonalThemeDto";

/** What the admin website sets; a window needs both ends in order, other modes keep none. */
export const SetSeasonalThemeSchema = SeasonalThemeBaseSchema.superRefine((value, context) => {
  if (value.mode !== "WINDOW") {
    if (value.startsAt || value.endsAt) {
      context.addIssue({ code: "custom", path: ["startsAt"], message: "Only a window has a start and an end" });
    }

    return;
  }

  if (!value.startsAt || !value.endsAt || value.startsAt >= value.endsAt) {
    context.addIssue({ code: "custom", path: ["endsAt"], message: "A window needs a start before its end" });
  }
});

export type SetSeasonalThemeDto = z.infer<typeof SetSeasonalThemeSchema>;
