import { useQueryClient } from "@tanstack/vue-query";
import { computed, type Ref, ref } from "vue";

import { campaignKey } from "@/core/api/queryClient";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useCan } from "@/core/permissions/useCan";
import { settingsQuery } from "@/modules/campaign-settings/queries";

import { changeCharacterState, type CharacterState, type FullCharacter, type StateCommand } from "./api";

/**
 * Changes of a character's live state at the table. Each command is a delta (damage 7, one slot
 * used), so changes of several people add up; the answer replaces the state in the cached sheet.
 * One change runs at a time per sheet (`busy`), so quick taps stay in order.
 */
export function useCharacterState(campaignId: Ref<string | null>, character: Ref<FullCharacter | null>) {
  const queryClient = useQueryClient();
  const busy = ref(false);
  const { role, isAdministrator } = useCan();
  const settings = useCampaignQuery(campaignId, settingsQuery);
  const { campaign } = useCurrentCampaign();

  /** Game master, editors and administrators always; the player their own while the campaign allows it. */
  const canChange = computed(() => {
    const current = character.value;
    if (!current || current.status === "ARCHIVED" || campaign.value?.readOnly) return false;
    if (role.value !== "PLAYER" || isAdministrator.value) return true;
    return settings.data.value?.playerRights.changeHitPoints ?? false;
  });
  /** Inspiration is given by the game master; players only use it. */
  const canGrantInspiration = computed(() => canChange.value && role.value !== "PLAYER");

  async function send(command: StateCommand) {
    const current = character.value;
    const id = campaignId.value;
    if (!current || !id) return null;
    busy.value = true;
    try {
      const answer = await changeCharacterState(id, current.id, command);
      queryClient.setQueryData<FullCharacter>(campaignKey(id, "characters", "detail", current.id), (cached) =>
        cached && cached.view === "FULL" ? { ...cached, state: answer.state } : cached,
      );
      return answer;
    } finally {
      busy.value = false;
    }
  }

  return { send, busy, canChange, canGrantInspiration };
}

/**
 * Commands that bring hit points back to what they were (an undo of damage or healing), or null
 * when the change did more than move hit points: death saves, stability or concentration can't be
 * set back, so such a change offers no undo.
 */
export function hitPointsBack(before: CharacterState, after: CharacterState): StateCommand[] | null {
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  if (!same(before.deathSaves, after.deathSaves) || !same(before.concentration, after.concentration)) return null;
  return [
    { action: "SET_HIT_POINTS", current: before.hitPoints.current },
    { action: "SET_TEMP_HIT_POINTS", amount: before.hitPoints.temp },
  ];
}

/** Dice as the API names them (`D10`) to their faces. */
export const facesOf = (die: string) => Number(/(\d+)$/.exec(die)?.[1] ?? 0);
