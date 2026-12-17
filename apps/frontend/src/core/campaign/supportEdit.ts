import { useQueryClient } from "@tanstack/vue-query";
import { computed, readonly, ref, type Ref } from "vue";

import { campaignKey } from "@/core/api/queryClient";

/**
 * Campaigns an administrator opened for support and unlocked for changes in this tab ("Bearbeiten
 * erlauben"). Every request names them in `x-support-edit`, so the API lets their changes through;
 * without it an administrator outside a campaign reads it only (`readOnly` `SUPPORT`). Kept in
 * `sessionStorage`: a new tab or a new session starts read-only again.
 */
const STORAGE_KEY = "questaria.supportEdits";
const HEADER = "x-support-edit";

function stored(): string[] {
  try {
    const value: unknown = JSON.parse(globalThis.sessionStorage?.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : [];
  } catch {
    // A damaged entry starts read-only, which is the safe side.
    return [];
  }
}

const unlocked: Ref<string[]> = ref(stored());

function save(ids: string[]): void {
  unlocked.value = ids;
  globalThis.sessionStorage?.setItem(STORAGE_KEY, JSON.stringify(ids));
}

/** The header naming the unlocked campaigns, or nothing while none is. */
export function supportEditHeaders(): Record<string, string> {
  return unlocked.value.length ? { [HEADER]: unlocked.value.join(",") } : {};
}

/** Forgets every unlock (another account signed in). */
export function forgetSupportEdits(): void {
  save([]);
}

/** Unlocking and locking a campaign; either reloads the campaign's data with the new rights. */
export function useSupportEdit(campaignId: Ref<string | null | undefined>) {
  const queryClient = useQueryClient();
  const editing = computed(() => !!campaignId.value && unlocked.value.includes(campaignId.value));

  async function set(on: boolean): Promise<void> {
    const id = campaignId.value;
    if (!id) return;
    save(on ? [...new Set([...unlocked.value, id])] : unlocked.value.filter((other) => other !== id));
    await queryClient.resetQueries({ queryKey: campaignKey(id) });
  }

  return { editing, unlocked: readonly(unlocked), unlock: () => set(true), lock: () => set(false) };
}
