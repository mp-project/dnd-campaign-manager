import { computed, readonly, ref, type Ref } from "vue";

/**
 * Looking at a campaign through a player's eyes in this tab: game master and editors check what one
 * player sees, or show the players' board on a second screen as every player sees it. Every request
 * of that campaign names the player in `x-view-as`, and the API answers as that player, but never
 * with more than the one asking reads, and changes nothing. Kept in `sessionStorage`, so it belongs
 * to the tab (or pop-out window) it was opened in.
 */
const STORAGE_KEY = "questaria.viewAs";
const HEADER = "x-view-as";

/** Every player at once, the view the presentation shows. */
export const EVERY_PLAYER = "players";

/** The URL parameter opening a tab in the view (`?ansicht=<account id>` or `?ansicht=alle`). */
export const VIEW_AS_QUERY = "ansicht";

type ViewAs = { campaignId: string; player: string };

function stored(): ViewAs | null {
  try {
    const value: unknown = JSON.parse(globalThis.sessionStorage?.getItem(STORAGE_KEY) ?? "null");
    if (value && typeof value === "object" && "campaignId" in value && "player" in value) {
      const { campaignId, player } = value as Record<string, unknown>;
      if (typeof campaignId === "string" && typeof player === "string") return { campaignId, player };
    }
    return null;
  } catch {
    // A damaged entry shows the own view, which is the safe side.
    return null;
  }
}

const current: Ref<ViewAs | null> = ref(stored());

function save(value: ViewAs | null): void {
  current.value = value;
  if (value) globalThis.sessionStorage?.setItem(STORAGE_KEY, JSON.stringify(value));
  else globalThis.sessionStorage?.removeItem(STORAGE_KEY);
}

/** The player whose view the requests of this campaign ask for; null for the own view. */
function viewAsPlayerOf(campaignId: string): string | null {
  return current.value?.campaignId === campaignId ? current.value.player : null;
}

/** The header for a request of the campaign, or nothing in the own view. */
export function viewAsHeaders(campaignId: string): Record<string, string> {
  const player = viewAsPlayerOf(campaignId);
  return player ? { [HEADER]: player } : {};
}

/** The value of `VIEW_AS_QUERY`: `alle` is every player, else an account id. */
export function viewAsOfQuery(value: unknown): string | null {
  if (typeof value !== "string" || !value) return null;
  return value === "alle" ? EVERY_PLAYER : value;
}

/** Starts or changes the view of a campaign; true when it changed, so its data must be loaded again. */
export function startViewAs(campaignId: string, player: string): boolean {
  if (viewAsPlayerOf(campaignId) === player) return false;
  save({ campaignId, player });
  return true;
}

/** Back to the own view; true when there was another one. */
export function endViewAs(): boolean {
  const was = current.value !== null;
  save(null);
  return was;
}

/** The view of the campaign shown. */
export function useViewAs(campaignId: Ref<string | null | undefined>) {
  const player = computed(() => (campaignId.value ? viewAsPlayerOf(campaignId.value) : null));
  return { player, everyPlayer: computed(() => player.value === EVERY_PLAYER), current: readonly(current) };
}

/** Address of a campaign page shown as a player (`alle` for every player). */
export function viewAsQueryOf(player: string): Record<string, string> {
  return { [VIEW_AS_QUERY]: player === EVERY_PLAYER ? "alle" : player };
}
