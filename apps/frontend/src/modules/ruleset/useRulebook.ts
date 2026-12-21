import { computed } from "vue";

import { useCampaignEdition } from "@/core/campaign/campaign";
import { useEditionI18n } from "@/core/i18n";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { CONDITIONS } from "@/core/rules/vocabulary";

import { type Chapter, CHAPTERS, type Condition, SECTION_IDS, type TextChapterId } from "./rulebook";

/** One entry of the rules to show or search: a section or a condition, in the campaign's edition. */
export type RuleEntry = { id: string; chapter: Chapter; title: string; text: string };

/**
 * The rules in the wording of the open campaign's edition: every section and every condition with
 * title and text, and the edition's name for the header.
 */
export function useRulebook() {
  const edition = useCampaignEdition();
  // i18n-dynamic: ruleset.sections.*, ruleset.conditions.*, ruleset.chapters.*
  const { t } = useEditionI18n(() => edition.value);
  const rules = useRuleLabels();

  const sections = computed<RuleEntry[]>(() =>
    (Object.keys(SECTION_IDS) as TextChapterId[]).flatMap((chapterId) =>
      SECTION_IDS[chapterId].map((id) => ({
        id,
        chapter: CHAPTERS.find((chapter) => chapter.id === chapterId)!,
        title: t(`ruleset.sections.${id}.title` as never),
        text: t(`ruleset.sections.${id}.text` as never),
      })),
    ),
  );
  const conditions = computed<RuleEntry[]>(() =>
    CONDITIONS.map((condition: Condition) => ({
      id: condition,
      chapter: CHAPTERS.find((chapter) => chapter.id === "conditions")!,
      title: rules.condition(condition),
      text: t(`ruleset.conditions.${condition}` as never),
    })),
  );

  return {
    edition,
    entries: computed(() => [...sections.value, ...conditions.value]),
    entriesOf: (chapter: Chapter) => [...sections.value, ...conditions.value].filter((entry) => entry.chapter.id === chapter.id),
    chapterTitle: (chapter: Chapter) => t(`ruleset.chapters.${chapter.id}` as never),
    conditionText: (condition: Condition) => t(`ruleset.conditions.${condition}` as never),
  };
}
