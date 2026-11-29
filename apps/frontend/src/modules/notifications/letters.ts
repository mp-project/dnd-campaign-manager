import { roleMessageKey } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";

import type { Letter } from "./api";

export type LetterText = { title: string; body: string; from: string };

const text = (value: Letter["params"][string] | undefined): string => (typeof value === "string" ? value : "");

/**
 * Title, text and sender of a letter in the reader's language, from its kind and parameters. A
 * kind this client doesn't know yet (a newer server) gets a general text instead of failing.
 */
export function useLetterText() {
  const { t } = useAppI18n();

  return (letter: Letter): LetterText => {
    switch (letter.kind) {
      case "CAMPAIGN_INVITATION": {
        const campaign = text(letter.params.campaignName);
        const name = text(letter.params.invitedByName);
        const roleCode = text(letter.params.role);
        const role = roleCode === "EDITOR" || roleCode === "PLAYER" ? t(roleMessageKey(roleCode)) : roleCode;
        return {
          title: t("notifications.letters.campaignInvitation.title", { campaign }),
          body: name
            ? t("notifications.letters.campaignInvitation.body", { name, role, campaign })
            : t("notifications.letters.campaignInvitation.bodyUnknown", { role, campaign }),
          from: name || t("notifications.letter.fromQuestaria"),
        };
      }
      case "CAMPAIGN_DELETED": {
        const campaign = text(letter.params.campaignName);
        const name = text(letter.params.deletedByName);
        return {
          title: t("notifications.letters.campaignDeleted.title", { campaign }),
          body: name
            ? t("notifications.letters.campaignDeleted.body", { name, campaign })
            : t("notifications.letters.campaignDeleted.bodyUnknown", { campaign }),
          from: t("notifications.letter.fromQuestaria"),
        };
      }
      default:
        return {
          title: t("notifications.letter.unknownTitle"),
          body: t("notifications.letter.unknownBody"),
          from: t("notifications.letter.fromQuestaria"),
        };
    }
  };
}
