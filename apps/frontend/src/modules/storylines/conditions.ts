/**
 * Conditions of ways in words. A condition (`ALL`/`ANY` of others, `NOT`, and the kinds that test
 * something) becomes a tree to show (`conditionTree`: `NOT` folded into the node it negates, so
 * "nicht alle davon"/"keines davon" read as one heading) and a short text for the way on the canvas
 * (`useConditionText().short`: the first test, and how many more there are).
 *
 * Names come from the storyline (its scenes and their outcomes, `references` for quests and
 * subjects) and the campaign's flags; what can't be named shows as unknown content, never as an id.
 */
import { computed, type MaybeRefOrGetter, toValue } from "vue";

import type { components } from "@/core/api/generated/schema";
import { useReferences } from "@/core/content/references";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import type { CampaignFlag } from "@/modules/campaign-state/api";

import type { Storyline } from "./api";

export type StorylineCondition = components["schemas"]["StorylineCondition"];
/** A condition that tests something (not a group, not a negation). */
export type ConditionTest = Exclude<StorylineCondition, { type: "ALL" | "ANY" | "NOT" }>;

export type ConditionNode =
  | { kind: "group"; mode: "ALL" | "ANY"; negated: boolean; children: ConditionNode[] }
  | { kind: "test"; negated: boolean; test: ConditionTest };

/** The condition as a tree; `NOT` turns into `negated` on what it wraps (twice cancels out). */
export function conditionTree(condition: StorylineCondition, negated = false): ConditionNode {
  if (condition.type === "NOT") return conditionTree(condition.condition, !negated);
  if ("conditions" in condition) {
    return { kind: "group", mode: condition.type, negated, children: condition.conditions.map((child) => conditionTree(child)) };
  }
  return { kind: "test", negated, test: condition };
}

/** Every test in the condition, in reading order. */
export function conditionTests(node: ConditionNode): Extract<ConditionNode, { kind: "test" }>[] {
  return node.kind === "test" ? [node] : node.children.flatMap(conditionTests);
}

export type ConditionNames = {
  sections: Storyline["sections"];
  references: Storyline["references"];
  flags: readonly Pick<CampaignFlag, "id" | "name">[];
};

export function useConditionText(names: () => ConditionNames) {
  const { t } = useAppI18n();
  const format = useFormat();
  const quoted = (name: string) => t("storylines.conditions.quoted", { name });
  const unknown = () => t("common.reference.unknownInline");

  const sectionName = (id: string) => {
    const section = names().sections.find((entry) => entry.id === id);
    return section ? quoted(section.name) : unknown();
  };
  const assetName = (id: string) => {
    const reference = names().references.find((entry) => entry.assetId === id);
    return reference ? quoted(reference.name) : unknown();
  };

  function testText(test: ConditionTest): string {
    switch (test.type) {
      case "OUTCOME": {
        const outcomes = names().sections.find((entry) => entry.id === test.sectionId)?.outcomes ?? [];
        const labels = test.outcomeKeys.map((key) => quoted(outcomes.find((outcome) => outcome.key === key)?.label ?? key));
        return t("storylines.conditions.text.OUTCOME", { scene: sectionName(test.sectionId), outcomes: format.list(labels, "disjunction") });
      }
      case "SECTION_PLAYED":
        return t("storylines.conditions.text.SECTION_PLAYED", { scene: sectionName(test.sectionId) });
      case "FLAG": {
        const flag = names().flags.find((entry) => entry.id === test.flagId);
        return t("storylines.conditions.text.FLAG", { flag: flag ? quoted(flag.name) : unknown() });
      }
      case "QUEST_STATE":
        return t("storylines.conditions.text.QUEST_STATE", {
          quest: assetName(test.questAssetId),
          // i18n-dynamic: quests.states.*
          states: format.list(test.states.map((state) => t(`quests.states.${state}`)), "disjunction"),
        });
      case "REPUTATION_TIER":
        return t("storylines.conditions.text.REPUTATION_TIER", {
          subject: assetName(test.subjectAssetId),
          // i18n-dynamic: reputation.tiers.*
          tier: t(`reputation.tiers.${test.minTier}`),
        });
    }
  }

  /** A test as one line of the tree ("Nicht: …" when negated). */
  const lineOf = (node: Extract<ConditionNode, { kind: "test" }>) =>
    node.negated ? t("storylines.conditions.not", { text: testText(node.test) }) : testText(node.test);

  /** The heading of a group: "Alle davon", "Eines davon", "Nicht alle davon", "Keines davon". */
  const groupHeading = (node: Extract<ConditionNode, { kind: "group" }>) =>
    // i18n-dynamic: storylines.conditions.groups.*
    t(`storylines.conditions.groups.${node.negated ? "NOT_" : ""}${node.mode}`);

  /** The way's short text: the first test, and how many others there are. */
  function short(condition: StorylineCondition): string {
    const tree = conditionTree(condition);
    const tests = conditionTests(tree);
    const first = tests[0];
    if (!first) return t("storylines.conditions.label");
    const text = lineOf(first);
    if (tests.length === 1 && !(tree.kind === "group" && tree.negated)) {
      return first.negated
        ? t("storylines.conditions.whenNot", { text: testText(first.test) })
        : t("storylines.conditions.when", { text });
    }
    const more = tests.length - 1;
    // A group the whole condition negates, or "one of", can't be read from its first test alone.
    if (tree.kind === "group" && (tree.negated || tree.mode === "ANY")) {
      return t("storylines.conditions.whenGroup", { heading: groupHeading(tree), text, count: more });
    }
    return t("storylines.conditions.whenMore", more, { text, count: more });
  }

  return { testText, lineOf, groupHeading, short };
}

/** The content a condition names (quests, reputation subjects), to look their names up. */
function conditionAssetIds(condition: StorylineCondition | null): string[] {
  if (!condition) return [];
  if (condition.type === "ALL" || condition.type === "ANY") return condition.conditions.flatMap(conditionAssetIds);
  if (condition.type === "NOT") return conditionAssetIds(condition.condition);
  if (condition.type === "QUEST_STATE") return [condition.questAssetId];
  if (condition.type === "REPUTATION_TIER") return [condition.subjectAssetId];
  return [];
}

/**
 * The storyline's references plus the content conditions name that they don't know yet (chosen in
 * the condition editor, not saved): those are looked up (`useReferences`), readable ones named.
 */
export function useConditionReferences(
  campaignId: MaybeRefOrGetter<string | null>,
  references: () => Storyline["references"],
  conditions: () => readonly (StorylineCondition | null)[],
) {
  const missing = computed(() => {
    const known = new Set(references().map((reference) => reference.assetId));
    return [...new Set(conditions().flatMap(conditionAssetIds))].filter((id) => !known.has(id));
  });
  const lookups = useReferences(() => toValue(campaignId), missing);
  return computed<Storyline["references"]>(() => {
    const extra = missing.value.flatMap((assetId) => {
      const state = lookups.get(assetId);
      return state?.available ? [{ assetId, assetType: state.assetType, name: state.name }] : [];
    });
    return extra.length ? [...references(), ...extra] : references();
  });
}
