import { z } from "zod";

import type { AssetRelationDefinition } from "#src/modules/asset-links/index";
import {
  FACTION_MEMBER_ROLES,
  FACTION_RELATIONSHIP_KINDS,
} from "#src/modules/factions/domain/entities/FactionsTable";

/**
 * A person belongs to a faction (person → faction), as a plain member or one of its leaders. Set
 * through the link routes of the person; players see it when they read both.
 */
export const MEMBER_OF: AssetRelationDefinition = {
  type: "MEMBER_OF",
  sourceTypes: ["NPC"],
  targetTypes: ["FACTION"],
  metadataSchema: z.strictObject({ role: z.enum(FACTION_MEMBER_ROLES) }),
  playerVisible: true,
};

/**
 * How two factions stand to each other, the same both ways: stored once, on whichever faction set
 * it. Players see it when they read both.
 */
export const FACTION_RELATIONSHIP: AssetRelationDefinition = {
  type: "FACTION_RELATIONSHIP",
  sourceTypes: ["FACTION"],
  targetTypes: ["FACTION"],
  metadataSchema: z.strictObject({ kind: z.enum(FACTION_RELATIONSHIP_KINDS) }),
  playerVisible: true,
  symmetric: true,
};
