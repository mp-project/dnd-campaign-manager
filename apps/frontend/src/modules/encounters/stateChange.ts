import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { ref } from "vue";

import { useErrorText } from "@/core/api/errorText";
import { campaignKey } from "@/core/api/queryClient";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useToast } from "@/core/ui/toast";
import { useOfferExperience } from "@/modules/characters/progressEditing";

import { changeEncounterState, type EncounterOutcome, type EncounterState, type EncounterStateAnswer } from "./api";
import { useEncounterFormat } from "./format";
import type { StateTarget } from "./model";

type Target = {
  id: string;
  name: string;
  state: EncounterState;
  outcome: EncounterOutcome | null;
  version: number;
  /** The reward's experience, offered for distribution after a victory. */
  rewardExperience?: number | null;
};

/**
 * Changing an encounter's state, shared by the list's menu and the encounter's view. The toast says
 * what happened to the group's reputation (booked, taken back, subjects without an account) and
 * offers to go back to the state before, which takes a booking back again.
 */
export function useEncounterStateChange(campaignId: () => string | null | undefined) {
  const { t } = useAppI18n();
  const format = useFormat();
  const encounterFormat = useEncounterFormat();
  const toast = useToast();
  const errorText = useErrorText();
  const queryClient = useQueryClient();
  const busy = ref(false);
  const offerExperience = useOfferExperience();

  const stateMutation = useMutation({ mutationFn: (args: Parameters<typeof changeEncounterState>) => changeEncounterState(...args) });

  async function refresh(id: string): Promise<void> {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: campaignKey(id, "encounters") }),
      queryClient.invalidateQueries({ queryKey: campaignKey(id, "reputation") }),
    ]);
  }

  /** What the change did to the reputation, as sentences after the state. */
  function reputationText(reputation: EncounterStateAnswer["reputation"]): string[] {
    if (!reputation) return [];
    return [
      ...(reputation.withdrawn ? [t("encounters.toast.withdrawn", reputation.withdrawn, { count: reputation.withdrawn })] : []),
      ...(reputation.booked ? [t("encounters.toast.booked", reputation.booked, { count: reputation.booked })] : []),
      ...(reputation.missing.length ? [t("encounters.toast.missing", { names: format.list(reputation.missing.map((ref) => ref.name)) })] : []),
    ];
  }

  function change(encounter: Target, to: StateTarget): Promise<void> {
    const id = campaignId();
    if (!id || busy.value) return Promise.resolve();
    busy.value = true;
    const before: StateTarget = { state: encounter.state, outcome: encounter.outcome };
    return (async () => {
      try {
        const answer = await stateMutation.mutateAsync([id, encounter.id, to.state, to.outcome, encounter.version]);
        const message = [t("encounters.toast.stateChanged", { name: encounter.name, state: encounterFormat.state(to) }), ...reputationText(answer.reputation)];
        toast.show(message.join(" "), {
          tone: answer.reputation?.missing.length ? "info" : "ok",
          action: {
            label: t("common.actions.undo"),
            run: () => change({ ...encounter, state: answer.state, outcome: answer.outcome, version: answer.version }, before),
          },
        });
        // Newly a victory (also a defeat corrected to one): the experience is offered.
        const wasVictory = before.state === "COMPLETED" && before.outcome === "VICTORY";
        if (to.state === "COMPLETED" && to.outcome === "VICTORY" && !wasVictory) offerExperience(encounter.rewardExperience);
      } catch (error) {
        toast.show(errorText(error), { tone: "danger" });
      } finally {
        busy.value = false;
        await refresh(id);
      }
    })();
  }

  return { busy, change };
}
