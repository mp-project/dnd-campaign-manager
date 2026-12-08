import { z } from "zod";

import type { AssetRelationDefinition } from "#src/modules/asset-links/index";
import { NPC_RELATIONSHIP_KINDS } from "#src/modules/npcs/domain/entities/NpcsTable";

/**
 * A relationship between two persons, set through the link routes with its `kind`. Players see it
 * when they read both persons. It reads source → target: `SUBORDINATE` the source is subordinate to
 * the target, `DISTRUSTS` the source distrusts it; the other kinds read the same both ways.
 */
export const NPC_RELATIONSHIP: AssetRelationDefinition = {
  type: "NPC_RELATIONSHIP",
  sourceTypes: ["NPC"],
  targetTypes: ["NPC"],
  metadataSchema: z.strictObject({ kind: z.enum(NPC_RELATIONSHIP_KINDS) }),
  playerVisible: true,
};
