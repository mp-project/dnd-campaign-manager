import type { StorylineEffectDto } from "#src/modules/storylines/domain/dto/BaseStorylineSectionDto";
import type { StorylineConnectionsSchema } from "#src/modules/storylines/domain/dto/BaseStorylineDto";
import type { STORYLINE_SECTION_KINDS } from "#src/modules/storylines/domain/entities/StorylinesTable";
import type { StorylineCondition } from "#src/modules/storylines/domain/StorylineCondition";
import type { z } from "zod";

/** A scene as the game table needs it: what decides how it is played, no texts. */
type PlayedScene = {
  id: string;
  assetId: string;
  name: string;
  active: boolean;
  kind: (typeof STORYLINE_SECTION_KINDS)[number];
  repeatable: boolean;
  nextStorylineAssetId: string | null;
  outcomeKeys: string[];
  /** What should follow the scene; applied one by one at the table. */
  effects: StorylineEffectDto[];
  /** Steps of the scene and of its variants. */
  stepKeys: string[];
  variants: { key: string; condition: StorylineCondition | null }[];
  entryCondition: StorylineCondition | null;
};

/** A storyline with its scenes (archived ones too) and the ways between them. */
export type PlayedStoryline = {
  id: string;
  assetId: string;
  connections: z.infer<typeof StorylineConnectionsSchema>;
  sections: PlayedScene[];
};
