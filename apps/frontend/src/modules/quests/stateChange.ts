import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { ref } from "vue";

import { useErrorText } from "@/core/api/errorText";
import { campaignKey } from "@/core/api/queryClient";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useToast } from "@/core/ui/toast";
import { useOfferExperience } from "@/modules/characters/progressEditing";

import { changeQuestState, type QuestState, type QuestStateAnswer, rerunQuest } from "./api";

type Target = {
  id: string;
  name: string;
  state: QuestState;
  version: number;
  /** The reward, whose experience is offered for distribution once the quest is completed. */
  rewards?: { experience?: number | null } | null;
};

/**
 * Changing a quest's state and running it again, shared by the list's menu and the quest's view.
 * The toast says what happened to the group's reputation (booked, taken back, subjects without an
 * account) and offers to go back to the state before, which takes a booking back again.
 */
export function useQuestStateChange(campaignId: () => string | null | undefined) {
  const { t } = useAppI18n();
  const format = useFormat();
  const toast = useToast();
  const errorText = useErrorText();
  const queryClient = useQueryClient();
  const busy = ref(false);
  const offerExperience = useOfferExperience();

  const stateMutation = useMutation({ mutationFn: (args: Parameters<typeof changeQuestState>) => changeQuestState(...args) });
  const rerunMutation = useMutation({ mutationFn: (args: Parameters<typeof rerunQuest>) => rerunQuest(...args) });

  async function refresh(id: string): Promise<void> {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: campaignKey(id, "quests") }),
      queryClient.invalidateQueries({ queryKey: campaignKey(id, "reputation") }),
    ]);
  }

  /** What the change did to the reputation, as sentences after the state. */
  function reputationText(reputation: QuestStateAnswer["reputation"]): string[] {
    if (!reputation) return [];
    return [
      ...(reputation.withdrawn ? [t("quests.toast.withdrawn", reputation.withdrawn, { count: reputation.withdrawn })] : []),
      ...(reputation.booked ? [t("quests.toast.booked", reputation.booked, { count: reputation.booked })] : []),
      ...(reputation.missing.length ? [t("quests.toast.missing", { names: format.list(reputation.missing.map((ref) => ref.name)) })] : []),
    ];
  }

  async function run(work: () => Promise<void>): Promise<void> {
    const id = campaignId();
    if (!id || busy.value) return;
    busy.value = true;
    try {
      await work();
    } catch (error) {
      toast.show(errorText(error), { tone: "danger" });
    } finally {
      busy.value = false;
      await refresh(id);
    }
  }

  function change(quest: Target, state: QuestState): Promise<void> {
    return run(async () => {
      const id = campaignId()!;
      const before = quest.state;
      const answer = await stateMutation.mutateAsync([id, quest.id, state, quest.version]);
      // i18n-dynamic: quests.states.*
      const message = [t("quests.toast.stateChanged", { name: quest.name, state: t(`quests.states.${state}`) }), ...reputationText(answer.reputation)];
      toast.show(message.join(" "), {
        tone: answer.reputation?.missing.length ? "info" : "ok",
        action: { label: t("common.actions.undo"), run: () => change({ ...quest, state: answer.state, version: answer.version }, before) },
      });
      if (state === "COMPLETED" && before !== "COMPLETED") offerExperience(quest.rewards?.experience);
    });
  }

  function rerun(quest: Target): Promise<void> {
    return run(async () => {
      const answer = await rerunMutation.mutateAsync([campaignId()!, quest.id, quest.version]);
      toast.show(t("quests.toast.rerun", { name: quest.name, run: answer.run }));
    });
  }

  return { busy, change, rerun };
}
