import { useAppI18n } from "@/core/i18n";

import type { ChoiceRow } from "./classParts";

/**
 * How the editor names a choice of the class (choices carry no name of their own): its kind and
 * where it is made, "Kampfstil (Stufe 1)", or its kind and number when it has no level yet.
 */
export function useChoiceLabel() {
  const { t } = useAppI18n();
  return (choice: Pick<ChoiceRow, "choiceType" | "level" | "key">) => {
    // i18n-dynamic: classes.choiceTypes.*
    const kind = t(`classes.choiceTypes.${choice.choiceType}`);
    const level = choice.level.trim();
    return level ? t("classes.editor.choiceAtLevel", { kind, level }) : t("classes.editor.choiceAtStart", { kind });
  };
}
