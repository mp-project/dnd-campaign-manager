import { useQueryClient } from "@tanstack/vue-query";
import { onBeforeUnmount, ref, watch } from "vue";

import { campaignKey } from "@/core/api/queryClient";
import { useToast } from "@/core/ui/toast";

import type { GameTable, TableSession } from "./api";
import { useGameTableErrorText } from "./errors";
import { elapsedMs } from "./model";
import { gameTableQuery } from "./queries";
import { storylineSectionQuery } from "@/modules/storylines/queries";

const WAIT_FOR_SCENE_MS = 600;

/**
 * Changes at the table, one at a time (`busy`): the answer is the whole table and shows at once (a new
 * scene once it is loaded, at most a moment later); an
 * error is a toast, and the table loads again, since a refusal mostly means somebody else was faster.
 */
export function useGameTableActions(campaignId: () => string) {
  const toast = useToast();
  const errorText = useGameTableErrorText();
  const queryClient = useQueryClient();
  const busy = ref(false);

  /** Returns whether it worked. */
  async function run(work: (campaignId: string) => Promise<GameTable>): Promise<boolean> {
    if (busy.value) return false;
    const id = campaignId();
    busy.value = true;
    try {
      const table = await work(id);
      if (table.scene) {
        const { storylineId, sectionId } = table.scene;
        const scene = queryClient.prefetchQuery(storylineSectionQuery(id, storylineId, sectionId));
        await Promise.race([scene, new Promise((resolve) => setTimeout(resolve, WAIT_FOR_SCENE_MS))]);
      }
      // A reload on its way would bring the table from before the change.
      await queryClient.cancelQueries({ queryKey: gameTableQuery(id).queryKey });
      queryClient.setQueryData(gameTableQuery(id).queryKey, table);
      return true;
    } catch (error) {
      toast.show(errorText(error), { tone: "danger" });
      await queryClient.invalidateQueries({ queryKey: campaignKey(id, "game-table") });
      await queryClient.invalidateQueries({ queryKey: campaignKey(id, "sessions") });
      return false;
    } finally {
      busy.value = false;
    }
  }

  return { busy, run };
}

export type GameTableActions = ReturnType<typeof useGameTableActions>;

/** The session's clock, ticking while it runs and standing while it is paused. */
export function useSessionClock(session: () => Pick<TableSession, "startedAt" | "pausedAt" | "pausedMs"> | null | undefined) {
  const elapsed = ref(0);
  let timer: ReturnType<typeof setInterval> | undefined;
  const tick = () => {
    const current = session();
    elapsed.value = current ? elapsedMs(current, Date.now()) : 0;
  };
  watch(
    session,
    (current) => {
      clearInterval(timer);
      tick();
      if (current && !current.pausedAt) timer = setInterval(tick, 1000);
    },
    { immediate: true },
  );
  onBeforeUnmount(() => clearInterval(timer));
  return elapsed;
}
