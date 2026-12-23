import type { IconName } from "@/components/base/iconNames";
import { roleMessageKey } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import type { MessageKey } from "@/core/i18n/keys";

import type { Letter } from "./api";

export type LetterText = { title: string; body: string; from: string };

/** The sign and the name of a letter's kind. */
export function letterSign(kind: string) {
  switch (kind) {
    case "CAMPAIGN_INVITATION":
      return { icon: "nav-kampagne", label: "notifications.kinds.invitation" } as const satisfies Sign;
    case "CAMPAIGN_DELETED":
      return { icon: "nav-kampagne", label: "notifications.kinds.campaign" } as const satisfies Sign;
    case "SESSION_INVITATION":
    case "SESSION_RESCHEDULED":
    case "SESSION_CANCELLED":
    case "SESSION_REMINDER":
      return { icon: "nav-sessions", label: "notifications.kinds.session" } as const satisfies Sign;
    case "MARKETPLACE_APPROVED":
    case "MARKETPLACE_REJECTED":
    case "MARKETPLACE_LOCKED":
      return { icon: "nav-marketplace", label: "notifications.kinds.marketplace" } as const satisfies Sign;
    case "MARKETPLACE_REPORT_RECEIVED":
    case "MARKETPLACE_REPORT_DECIDED":
      return { icon: "nav-marketplace", label: "notifications.kinds.report" } as const satisfies Sign;
    case "CONTENT_UPDATE":
      return { icon: "ui-refresh", label: "notifications.kinds.update" } as const satisfies Sign;
    case "ADMIN_MESSAGE":
      return { icon: "ui-scroll", label: "notifications.kinds.team" } as const satisfies Sign;
    default:
      return { icon: "ui-mail", label: "notifications.kinds.other" } as const satisfies Sign;
  }
}
type Sign = { icon: IconName; label: string };

const text = (value: Letter["params"][string] | undefined): string => (typeof value === "string" ? value : "");

/**
 * Title, text and sender of a letter in the reader's language, from its kind and parameters. A
 * kind this client doesn't know yet (a newer server) gets a general text instead of failing.
 */
export function useLetterText() {
  const { t } = useAppI18n();
  const { date } = useFormat();

  /** The parameters every session letter carries; the start in the reader's time zone. */
  const sessionParams = (letter: Letter) => ({
    campaign: text(letter.params.campaignName),
    session: text(letter.params.sessionName),
    number: typeof letter.params.number === "number" ? letter.params.number : 0,
    when: date(text(letter.params.startsAt), "dateTime"),
    name: text(letter.params.senderName),
  });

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
          body:
            letter.params.reason === "accountDeleted"
              ? t("notifications.letters.campaignDeleted.bodyAccountDeleted", { campaign })
              : name
                ? t("notifications.letters.campaignDeleted.body", { name, campaign })
                : t("notifications.letters.campaignDeleted.bodyUnknown", { campaign }),
          from: t("notifications.letter.fromQuestaria"),
        };
      }
      case "SESSION_INVITATION":
      case "SESSION_RESCHEDULED":
      case "SESSION_CANCELLED": {
        const params = sessionParams(letter);
        const key = { SESSION_INVITATION: "sessionInvitation", SESSION_RESCHEDULED: "sessionRescheduled", SESSION_CANCELLED: "sessionCancelled" } as const;
        // i18n-dynamic: notifications.letters.sessionInvitation.*, notifications.letters.sessionRescheduled.*, notifications.letters.sessionCancelled.*
        const base = `notifications.letters.${key[letter.kind]}` as const;
        return {
          title: t(`${base}.title`, params),
          body: t(`${base}.body`, params),
          from: params.name || params.campaign,
        };
      }
      case "SESSION_REMINDER": {
        const params = sessionParams(letter);
        // Reminders come in two kinds: before the start (to those who said yes) and before the reply date.
        const answer = letter.messageKey === "notifications.letters.sessionAnswerReminder";
        return {
          title: t(answer ? "notifications.letters.sessionAnswerReminder.title" : "notifications.letters.sessionReminder.title", params),
          body: t(answer ? "notifications.letters.sessionAnswerReminder.body" : "notifications.letters.sessionReminder.body", params),
          from: params.campaign,
        };
      }
      case "MARKETPLACE_APPROVED":
      case "MARKETPLACE_REJECTED":
      case "MARKETPLACE_LOCKED": {
        const params = {
          package: text(letter.params.packageTitle),
          version: text(letter.params.versionLabel),
        };
        // A rejected letter is a rejection or an approval taken back, told apart by its message.
        const key =
          letter.kind === "MARKETPLACE_APPROVED"
            ? "marketplaceApproved"
            : letter.kind === "MARKETPLACE_LOCKED"
              ? "marketplaceLocked"
              : letter.messageKey === "notifications.letters.marketplaceRevoked"
                ? "marketplaceRevoked"
                : "marketplaceRejected";
        // i18n-dynamic: notifications.letters.marketplaceApproved.*, notifications.letters.marketplaceRejected.*, notifications.letters.marketplaceRevoked.*, notifications.letters.marketplaceLocked.*
        const base = `notifications.letters.${key}` as const;
        return {
          title: t(`${base}.title`, params),
          body: key === "marketplaceApproved" ? t(`${base}.body`, params) : `${t(`${base}.body`, params)}\n\n${t("notifications.letters.marketplaceRedress")}`,
          from: t("notifications.letter.fromQuestaria"),
        };
      }
      case "CONTENT_UPDATE": {
        const params = {
          campaign: text(letter.params.campaignName),
          source: text(letter.params.sourceTitle),
          version: text(letter.params.versionLabel),
        };
        const official = letter.messageKey === "notifications.letters.contentUpdateOfficial";
        return {
          title: t(official ? "notifications.letters.contentUpdateOfficial.title" : "notifications.letters.contentUpdatePackage.title", params),
          body: t(official ? "notifications.letters.contentUpdateOfficial.body" : "notifications.letters.contentUpdatePackage.body", params),
          from: t("notifications.letter.fromQuestaria"),
        };
      }
      case "MARKETPLACE_REPORT_RECEIVED":
      case "MARKETPLACE_REPORT_DECIDED": {
        const params = {
          package: text(letter.params.packageTitle),
          // i18n-dynamic: marketplace.report.reasons.*
          reason: t(`marketplace.report.reasons.${text(letter.params.reason) || "OTHER"}` as MessageKey),
        };
        if (letter.kind === "MARKETPLACE_REPORT_RECEIVED") {
          return {
            title: t("notifications.letters.marketplaceReportReceived.title", params),
            body: t("notifications.letters.marketplaceReportReceived.body", params),
            from: t("notifications.letter.fromTeam"),
          };
        }
        const actionTaken = letter.params.decision === "ACTION_TAKEN";
        const note = text(letter.params.note);
        return {
          title: t("notifications.letters.marketplaceReportDecided.title", params),
          body: [
            t(actionTaken ? "notifications.letters.marketplaceReportDecided.actionTaken" : "notifications.letters.marketplaceReportDecided.noAction", params),
            note ? t("notifications.letters.marketplaceReportDecided.note", { note }) : "",
            t("notifications.letters.marketplaceReportDecided.redress"),
          ]
            .filter(Boolean)
            .join("\n\n"),
          from: t("notifications.letter.fromTeam"),
        };
      }
      case "ADMIN_MESSAGE":
        return {
          title: text(letter.params.subject) || t("notifications.letter.unknownTitle"),
          body: text(letter.params.body),
          from: t("notifications.letter.fromTeam"),
        };
      default:
        return {
          title: t("notifications.letter.unknownTitle"),
          body: t("notifications.letter.unknownBody"),
          from: t("notifications.letter.fromQuestaria"),
        };
    }
  };
}
