/**
 * The condition editor's model: a way's condition as a tree to edit. The root is always a group
 * ("Alle davon"/"Eines davon"); groups and tests carry `negated` instead of `NOT` nodes (as
 * `conditionTree` reads them), and a test row keeps the fields of every kind, so switching its kind
 * back and forth loses nothing until it is saved. `conditionOf` turns it back into what the API
 * stores: a root with one test becomes that test, an empty root no condition at all.
 */
import type { StorylineSectionSummary } from "./api";
import { type ConditionNode, conditionTree, type ConditionTest, type StorylineCondition } from "./conditions";

export const CONDITION_TYPES = ["OUTCOME", "SECTION_PLAYED", "FLAG", "QUEST_STATE", "REPUTATION_TIER"] as const;
export type ConditionType = (typeof CONDITION_TYPES)[number];
export const QUEST_STATES = ["PLANNED", "OFFERED", "ACCEPTED", "COMPLETED", "FAILED"] as const;
type QuestStateCode = (typeof QUEST_STATES)[number];
export const REPUTATION_TIERS = ["HOSTILE", "SUSPICIOUS", "NEUTRAL", "RESPECTED", "ALLIED"] as const;
type ReputationTierCode = (typeof REPUTATION_TIERS)[number];

/** The API's limits (`StorylineCondition.ts`). */
export const CONDITION_LIMITS = { depth: 4, group: 20, outcomes: 10 } as const;

export type EditTest = {
  id: string;
  kind: "test";
  negated: boolean;
  type: ConditionType;
  sectionId: string | null;
  outcomeKeys: string[];
  flagId: string | null;
  questAssetId: string | null;
  states: QuestStateCode[];
  subjectAssetId: string | null;
  minTier: ReputationTierCode;
};
export type EditGroup = { id: string; kind: "group"; mode: "ALL" | "ANY"; negated: boolean; children: EditNode[] };
export type EditNode = EditTest | EditGroup;

let counter = 0;
const nextId = () => `c${++counter}`;

export function blankTest(type: ConditionType = "FLAG"): EditTest {
  return {
    id: nextId(),
    kind: "test",
    negated: false,
    type,
    sectionId: null,
    outcomeKeys: [],
    flagId: null,
    questAssetId: null,
    states: [],
    subjectAssetId: null,
    minTier: "NEUTRAL",
  };
}

export const blankGroup = (mode: "ALL" | "ANY" = "ALL", children: EditNode[] = []): EditGroup => ({ id: nextId(), kind: "group", mode, negated: false, children });

function testOf(test: ConditionTest, negated: boolean): EditTest {
  const row = { ...blankTest(test.type), negated };
  switch (test.type) {
    case "OUTCOME":
      return { ...row, sectionId: test.sectionId, outcomeKeys: [...test.outcomeKeys] };
    case "SECTION_PLAYED":
      return { ...row, sectionId: test.sectionId };
    case "FLAG":
      return { ...row, flagId: test.flagId };
    case "QUEST_STATE":
      return { ...row, questAssetId: test.questAssetId, states: [...test.states] };
    case "REPUTATION_TIER":
      return { ...row, subjectAssetId: test.subjectAssetId, minTier: test.minTier };
  }
}

function nodeOf(node: ConditionNode): EditNode {
  return node.kind === "test"
    ? testOf(node.test, node.negated)
    : { id: nextId(), kind: "group", mode: node.mode, negated: node.negated, children: node.children.map(nodeOf) };
}

/** The tree to edit: always a group at the top. */
export function editTreeOf(condition: StorylineCondition | null): EditGroup {
  if (!condition) return blankGroup();
  const node = nodeOf(conditionTree(condition));
  return node.kind === "group" ? node : blankGroup("ALL", [node]);
}

const negate = (condition: StorylineCondition, negated: boolean): StorylineCondition => (negated ? { type: "NOT", condition } : condition);

function testCondition(test: EditTest): StorylineCondition {
  switch (test.type) {
    case "OUTCOME":
      return { type: "OUTCOME", sectionId: test.sectionId ?? "", outcomeKeys: test.outcomeKeys };
    case "SECTION_PLAYED":
      return { type: "SECTION_PLAYED", sectionId: test.sectionId ?? "" };
    case "FLAG":
      return { type: "FLAG", flagId: test.flagId ?? "" };
    case "QUEST_STATE":
      return { type: "QUEST_STATE", questAssetId: test.questAssetId ?? "", states: test.states };
    case "REPUTATION_TIER":
      return { type: "REPUTATION_TIER", subjectAssetId: test.subjectAssetId ?? "", minTier: test.minTier };
  }
}

function nodeCondition(node: EditNode): StorylineCondition {
  if (node.kind === "test") return negate(testCondition(node), node.negated);
  return negate({ type: node.mode, conditions: node.children.map(nodeCondition) }, node.negated);
}

/** What the API stores: null for an empty root, the single test for a root holding only it. */
export function conditionOf(root: EditGroup): StorylineCondition | null {
  if (root.children.length === 0) return null;
  const [only] = root.children;
  if (root.children.length === 1 && !root.negated && only) return nodeCondition(only);
  return nodeCondition(root);
}

/** How deep a condition nests (a group or a negation adds a level), as the API counts it. */
function conditionDepth(condition: StorylineCondition): number {
  if (condition.type === "ALL" || condition.type === "ANY") return 1 + Math.max(0, ...condition.conditions.map(conditionDepth));
  if (condition.type === "NOT") return 1 + conditionDepth(condition.condition);
  return 1;
}

/** Issue keys (`storylines.conditionEditor.errors.<key>`) by `<node id>` or `<node id>.<field>`. */
export function checkConditionTree(root: EditGroup, sections: readonly StorylineSectionSummary[]): Map<string, string> {
  const issues = new Map<string, string>();
  const active = new Map(sections.filter((section) => section.status !== "ARCHIVED").map((section) => [section.id, section]));

  function visit(node: EditNode, isRoot: boolean): void {
    if (node.kind === "group") {
      if (!isRoot && node.children.length === 0) issues.set(node.id, "emptyGroup");
      if (node.children.length > CONDITION_LIMITS.group) issues.set(node.id, "tooMany");
      for (const child of node.children) visit(child, false);
      return;
    }
    if (node.type === "OUTCOME" || node.type === "SECTION_PLAYED") {
      const section = node.sectionId ? active.get(node.sectionId) : undefined;
      if (!node.sectionId) issues.set(`${node.id}.section`, "sceneRequired");
      else if (!section) issues.set(`${node.id}.section`, "sceneGone");
      if (node.type === "OUTCOME" && section) {
        const known = new Set(section.outcomes.map((outcome) => outcome.key));
        if (node.outcomeKeys.length === 0) issues.set(`${node.id}.outcomes`, "outcomeRequired");
        else if (node.outcomeKeys.some((key) => !known.has(key))) issues.set(`${node.id}.outcomes`, "outcomeGone");
      }
    }
    if (node.type === "FLAG" && !node.flagId) issues.set(`${node.id}.flag`, "flagRequired");
    if (node.type === "QUEST_STATE") {
      if (!node.questAssetId) issues.set(`${node.id}.quest`, "questRequired");
      if (node.states.length === 0) issues.set(`${node.id}.states`, "stateRequired");
    }
    if (node.type === "REPUTATION_TIER" && !node.subjectAssetId) issues.set(`${node.id}.subject`, "subjectRequired");
  }

  visit(root, true);
  const condition = issues.size === 0 ? conditionOf(root) : null;
  if (condition && conditionDepth(condition) > CONDITION_LIMITS.depth) issues.set(root.id, "tooDeep");
  return issues;
}
