import type { MessageLocale } from "#core/email/locale";
import type { ReputationTier } from "#src/modules/reputation/domain/ReputationTiers";

/** The tiers' names, as the app shows them. */
const TIER_NAMES: Record<MessageLocale, Record<ReputationTier, string>> = {
  de: { HOSTILE: "Verfeindet", SUSPICIOUS: "Misstrauisch", NEUTRAL: "Neutral", RESPECTED: "Geachtet", ALLIED: "Verbündet" },
  en: { HOSTILE: "Hostile", SUSPICIOUS: "Suspicious", NEUTRAL: "Neutral", RESPECTED: "Respected", ALLIED: "Allied" },
};

type TierChangedPushInput = {
  subjectName: string;
  campaignName: string;
  fromTier: ReputationTier;
  toTier: ReputationTier;
  locale: MessageLocale;
};

/** Title and text of the push message to the game master, in the reader's language. */
export function tierChangedPush(input: TierChangedPushInput): { title: string; body: string } {
  const names = TIER_NAMES[input.locale];
  const from = names[input.fromTier];
  const to = names[input.toTier];

  return input.locale === "en"
    ? { title: `${input.subjectName}: now ${to}`, body: `The group's reputation went from ${from} to ${to} (${input.campaignName}).` }
    : { title: `${input.subjectName}: jetzt ${to}`, body: `Der Ruf der Gruppe ist von ${from} auf ${to} gewechselt (${input.campaignName}).` };
}
