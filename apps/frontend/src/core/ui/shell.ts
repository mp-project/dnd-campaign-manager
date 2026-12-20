import { defineStore } from "pinia";
import { computed, ref } from "vue";

const COLLAPSED_KEY = "questaria.navCollapsed";
/** Windows as narrow as an upright tablet, where the open sidebar would take too much of the page. */
const NARROW = "(max-width: 63.99rem)";

export type MobileNavFocus = "content" | "campaigns" | null;

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * State of the app shell: collapsed sidebar, the mobile menu, and whether an editor drawer is open
 * (mobile shells then give it the room of the campaign context and the bottom bar). The sidebar starts as this browser
 * left it; once the profile is loaded, the account's setting applies, and the toggle button saves to
 * it (`toggleNavCollapsed`, see `app/sidebarPreference`), so it follows the account to every device.
 * In narrow windows (upright tablets) it starts collapsed whatever the setting says; opening it there
 * lasts until it is closed or the page is reloaded and is never saved.
 */
export const useShellStore = defineStore("shell", () => {
  /** The account's choice, for windows with room. */
  const navPreference = ref(readCollapsed());
  const media = typeof window === "undefined" ? undefined : window.matchMedia?.(NARROW);
  const narrow = ref(media?.matches ?? false);
  const openWhileNarrow = ref(false);
  const navCollapsed = computed(() => (narrow.value ? !openWhileNarrow.value : navPreference.value));
  media?.addEventListener?.("change", (event) => {
    narrow.value = event.matches;
    openWhileNarrow.value = false;
  });
  const mobileNavOpen = ref(false);
  /**
   * `content` opens the mobile menu at the content groups (world, adventure, compendium),
   * `campaigns` with the campaign switch unfolded.
   */
  const mobileNavFocus = ref<MobileNavFocus>(null);
  /** Open editor drawers (counted, so a drawer replacing another never shows the bars in between). */
  const openEditors = ref(0);
  const editorOpen = computed(() => openEditors.value > 0);

  function setNavCollapsed(collapsed: boolean): void {
    navPreference.value = collapsed;
    try {
      localStorage.setItem(COLLAPSED_KEY, collapsed ? "1" : "0");
    } catch {
      // Without storage the choice lasts until the page is reloaded.
    }
  }

  /** The sidebar's own toggle button; unlike `setNavCollapsed`, it is saved to the account. */
  function toggleNavCollapsed(): void {
    if (narrow.value) openWhileNarrow.value = !openWhileNarrow.value;
    else setNavCollapsed(!navPreference.value);
  }

  /** Opens the sidebar for something inside it, without saving that to the account. */
  function expandNav(): void {
    if (narrow.value) openWhileNarrow.value = true;
    else setNavCollapsed(false);
  }

  function editorOpened(): void {
    openEditors.value += 1;
  }

  function editorClosed(): void {
    openEditors.value = Math.max(0, openEditors.value - 1);
  }

  function openMobileNav(focus: MobileNavFocus = null): void {
    mobileNavFocus.value = focus;
    mobileNavOpen.value = true;
  }

  function closeMobileNav(): void {
    mobileNavOpen.value = false;
  }

  return {
    navCollapsed,
    navPreference,
    mobileNavOpen,
    mobileNavFocus,
    editorOpen,
    editorOpened,
    editorClosed,
    setNavCollapsed,
    toggleNavCollapsed,
    expandNav,
    openMobileNav,
    closeMobileNav,
  };
});
