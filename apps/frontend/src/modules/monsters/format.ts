import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";

/** Texts of a monster's own values; its stat block has `useStatBlockFormat` (actors). */
export function useMonsterFormat() {
  const { t } = useAppI18n();
  const format = useFormat();

  /** The challenge rating with the experience it is worth ("1/4 (50 EP)"). */
  function challenge(rating: string, experience?: number): string {
    return experience === undefined ? rating : t("monsters.format.challenge", { rating, experience: format.number(experience) });
  }

  /** The last line of the stat block: challenge with experience and proficiency bonus. */
  function rank(rating: string, experience: number, proficiencyBonus: number): { label: string; text: string } {
    return {
      label: t("monsters.statBlock.challenge"),
      text: t("monsters.statBlock.challengeValue", {
        challenge: challenge(rating, experience),
        bonus: format.number(proficiencyBonus, { signDisplay: "always" }),
      }),
    };
  }

  return { challenge, rank };
}
