import { z } from "zod";

import type { StorylineCondition } from "#src/modules/storylines/domain/StorylineCondition";

/** `UNKNOWN`: the game's state doesn't say (an outcome nobody noted, a quest that is gone); the game master decides. */
const CONDITION_RESULTS = ["MET", "UNMET", "UNKNOWN"] as const;

type ConditionResult = (typeof CONDITION_RESULTS)[number];

/** One single condition of the tree, found by its `path`, with what the game's state says instead. */
const ConditionFactSchema = z.strictObject({
  /** Below the condition's root, e.g. `conditions.0.condition`; empty when the condition is a single one. */
  path: z.string(),
  result: z.enum(CONDITION_RESULTS),
  /** The quest's state or the reputation's tier right now; null for the other kinds and what is unknown. */
  actual: z.string().nullable(),
});

/** How a condition stands against the game's state: the whole, and each single condition for the reasons. */
export const ConditionCheckSchema = z.strictObject({
  result: z.enum(CONDITION_RESULTS),
  facts: z.array(ConditionFactSchema),
});

export type ConditionCheck = z.infer<typeof ConditionCheckSchema>;

/** The state of the game conditions ask for. What is missing from a map doesn't exist (any more). */
export type ConditionFacts = {
  /** By scene played: the outcomes it ended with, and whether one of its visits has none noted. */
  played: ReadonlyMap<string, { outcomeKeys: ReadonlySet<string>; undecided: boolean }>;
  flags: ReadonlyMap<string, boolean>;
  quests: ReadonlyMap<string, string>;
  tiers: ReadonlyMap<string, string>;
};

/** Reputation tiers from worst to best, to compare by order. */
const TIER_ORDER = ["HOSTILE", "SUSPICIOUS", "NEUTRAL", "RESPECTED", "ALLIED"];

const resultOf = (met: boolean): ConditionResult => (met ? "MET" : "UNMET");

const INVERTED = { MET: "UNMET", UNMET: "MET", UNKNOWN: "UNKNOWN" } as const;

/** Evaluates a condition with three values, so an unknown fact only matters where it decides. */
export function evaluateCondition(condition: StorylineCondition, facts: ConditionFacts): ConditionCheck {
  const found: ConditionCheck["facts"] = [];

  const visit = (node: StorylineCondition, path: string[]): ConditionResult => {
    switch (node.type) {
      case "ALL":
      case "ANY": {
        const results = node.conditions.map((child, index) => visit(child, [...path, "conditions", String(index)]));
        const decisive = node.type === "ALL" ? "UNMET" : "MET";

        if (results.includes(decisive)) return decisive;
        return results.includes("UNKNOWN") ? "UNKNOWN" : INVERTED[decisive];
      }
      case "NOT":
        return INVERTED[visit(node.condition, [...path, "condition"])];
      default: {
        const fact = leafOf(node, facts);

        found.push({ path: path.join("."), ...fact });
        return fact.result;
      }
    }
  };

  return { result: visit(condition, []), facts: found };
}

function leafOf(
  node: Exclude<StorylineCondition, { type: "ALL" | "ANY" | "NOT" }>,
  facts: ConditionFacts,
): { result: ConditionResult; actual: string | null } {
  switch (node.type) {
    case "SECTION_PLAYED":
      return { result: resultOf(facts.played.has(node.sectionId)), actual: null };
    case "OUTCOME": {
      const played = facts.played.get(node.sectionId);

      if (!played) return { result: "UNMET", actual: null };
      if (node.outcomeKeys.some((key) => played.outcomeKeys.has(key))) return { result: "MET", actual: null };
      return { result: played.undecided ? "UNKNOWN" : "UNMET", actual: null };
    }
    case "FLAG": {
      const isSet = facts.flags.get(node.flagId);

      return { result: isSet === undefined ? "UNKNOWN" : resultOf(isSet), actual: null };
    }
    case "QUEST_STATE": {
      const state = facts.quests.get(node.questAssetId);

      return state === undefined
        ? { result: "UNKNOWN", actual: null }
        : { result: resultOf((node.states as string[]).includes(state)), actual: state };
    }
    case "REPUTATION_TIER": {
      const tier = facts.tiers.get(node.subjectAssetId);

      return tier === undefined
        ? { result: "UNKNOWN", actual: null }
        : { result: resultOf(TIER_ORDER.indexOf(tier) >= TIER_ORDER.indexOf(node.minTier)), actual: tier };
    }
  }
}
