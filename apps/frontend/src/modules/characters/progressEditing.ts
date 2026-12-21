import { useQueryClient } from "@tanstack/vue-query";
import { computed, type Ref, ref } from "vue";
import { useRouter } from "vue-router";

import { errorMessageKey, isApiError } from "@/core/api/errors";
import { campaignKey } from "@/core/api/queryClient";
import type { MessageKey } from "@/core/i18n/keys";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { useCan } from "@/core/permissions/useCan";
import { useToast } from "@/core/ui/toast";

import { awardExperience, type FullCharacter, grantMilestone, levelUpCharacter, type LevelUpBody } from "./api";
import { listRouteName } from "./routes";


/** Splits experience over characters as evenly as whole points allow; the first ones get the rest. */
export function splitExperience(total: number, count: number): number[] {
  if (count <= 0) return [];
  const sign = total < 0 ? -1 : 1;
  const whole = Math.abs(total);
  const share = Math.floor(whole / count);
  const rest = whole - share * count;
  return Array.from({ length: count }, (_, index) => sign * (share + (index < rest ? 1 : 0)));
}

/**
 * Levelling up a character and the game master's awards. The level-up answers the whole character,
 * which replaces the cached sheet; awards reload the campaign's characters.
 */
export function useCharacterProgress(campaignId: Ref<string | null>, character: Ref<FullCharacter | null>) {
  const queryClient = useQueryClient();
  const busy = ref(false);
  const { role } = useCan();
  const { campaign } = useCurrentCampaign();

  const writable = computed(() => {
    const current = character.value;
    return !!current && current.status !== "ARCHIVED" && !campaign.value?.readOnly;
  });
  /** Game master, editors and administrators level up any character at any time; the player once a level is available. */
  const awards = computed(() => role.value !== "PLAYER");
  const canLevelUp = computed(() => writable.value && (awards.value || !!character.value?.progress.canLevelUp));

  async function run<T>(task: () => Promise<T>): Promise<T> {
    busy.value = true;
    try {
      return await task();
    } finally {
      busy.value = false;
    }
  }

  async function levelUp(body: LevelUpBody): Promise<FullCharacter | null> {
    const current = character.value;
    const id = campaignId.value;
    if (!current || !id) return null;
    return run(async () => {
      const answer = (await levelUpCharacter(id, current.id, body)) as FullCharacter;
      queryClient.setQueryData(campaignKey(id, "characters", "detail", current.id), answer);
      await queryClient.invalidateQueries({ queryKey: campaignKey(id, "characters"), exact: false, refetchType: "none" });
      return answer;
    });
  }

  async function award(amount: number): Promise<void> {
    const current = character.value;
    const id = campaignId.value;
    if (!current || !id) return;
    await run(() => awardExperience(id, { awards: [{ characterId: current.id, amount }] }));
    await queryClient.invalidateQueries({ queryKey: campaignKey(id, "characters") });
  }

  return { busy, writable, awards, canLevelUp, levelUp, award };
}

/** The group's awards from the character list: experience split or per character, or a milestone. */
export function useGroupProgress(campaignId: Ref<string | null>) {
  const queryClient = useQueryClient();
  const busy = ref(false);

  async function run(task: (id: string) => Promise<unknown>): Promise<void> {
    const id = campaignId.value;
    if (!id) return;
    busy.value = true;
    try {
      await task(id);
      await queryClient.invalidateQueries({ queryKey: campaignKey(id, "characters") });
    } finally {
      busy.value = false;
    }
  }

  return {
    busy,
    award: (awards: { characterId: string; amount: number }[]) => run((id) => awardExperience(id, { awards })),
    milestone: (level: number, characterIds?: string[]) => run((id) => grantMilestone(id, { level, ...(characterIds ? { characterIds } : {}) })),
  };
}

const LEVEL_UP_REASONS = ["levelNotAvailable", "rollingDisabled", "rollOutOfRange", "notOneLevel", "classUnavailable"] as const;

/** The text of a refused level-up: the server's reason where it names one, else the error's code. */
export function levelUpErrorKey(error: unknown): MessageKey {
  const reason = isApiError(error) ? (error.details as { reason?: unknown } | null)?.reason : null;
  if (typeof reason === "string" && (LEVEL_UP_REASONS as readonly string[]).includes(reason)) {
    // i18n-dynamic: characters.levelUp.errors.*
    return `characters.levelUp.errors.${reason}` as MessageKey;
  }
  return errorMessageKey(error);
}

/**
 * After an encounter or quest is finished: offers to distribute its reward's experience (game
 * master and editors), leading to the character list with the award prefilled. Nothing is booked
 * by itself.
 */
export function useOfferExperience() {
  const { t } = useAppI18n();
  const toast = useToast();
  const router = useRouter();
  const { can } = useCan();
  const { segment } = useCurrentCampaign();

  return (amount: number | null | undefined) => {
    if (!amount || amount <= 0 || !segment.value || !can("characters.award")) return;
    const campaign = segment.value;
    toast.show(t("characters.groupProgress.offer", { amount }), {
      tone: "info",
      action: {
        label: t("characters.groupProgress.distribute"),
        run: () => void router.push({ name: listRouteName("campaign"), params: { campaign }, query: { ep: String(amount) } }),
      },
    });
  };
}
