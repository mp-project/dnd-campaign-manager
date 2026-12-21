import { z } from "zod";

import { ResponseEncounterListSchema } from "#src/modules/encounters/index";
import { ResponseFactionListSchema } from "#src/modules/factions/index";
import { ResponseQuestListSchema } from "#src/modules/quests/index";
import { ResponseStorylineSectionListSchema } from "#src/modules/storylines/index";

/** Where content appears, each list as its own module answers it. */
export const ResponseContentAppearancesSchema = z.strictObject({
  /** The factions a person belongs to; empty for other content. */
  factions: ResponseFactionListSchema.shape.data,
  quests: ResponseQuestListSchema.shape.data,
  encounters: ResponseEncounterListSchema.shape.data,
  /** Scenes of the storylines; empty for players, who don't learn of them. */
  scenes: ResponseStorylineSectionListSchema.shape.data,
});

export type ResponseContentAppearancesDto = z.infer<typeof ResponseContentAppearancesSchema>;
