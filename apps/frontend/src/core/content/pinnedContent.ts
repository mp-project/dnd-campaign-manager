import { track } from "@/core/telemetry/analytics";
import { defineStore } from "pinia";
import { computed, ref, watch } from "vue";

import { closeContentPeek } from "@/core/content/contentPeek";

/**
 * Pinned windows (decision of 06.12.): content that stays open beside the work, to compare. On
 * the desktop they are docked in a column on the right (collapsible to icons at the edge); dragged
 * out or resized they float freely; minimized they wait as an icon at the edge. On phones they sit
 * behind one button as a fan and open as a sheet. Only what is pinned is remembered (kind and
 * asset), per campaign and browser session, never where the windows lay; at most `MAX_PINNED`.
 */
export const MAX_PINNED = 8;
/** Width of the docked column and of the edge with its icons (desktop; the work surface gives way). */
export const DOCK_WIDTH = 400;
export const EDGE_WIDTH = 52;

export type PinnedRect = { x: number; y: number; width: number; height: number };
export type PinnedWindow = {
  key: string;
  assetId: string;
  assetType: string;
  facet: string | null;
  minimized: boolean;
  /** Where it floats (pixels of the viewport); null while docked. */
  floating: PinnedRect | null;
  /** Stacking order among floating windows. */
  z: number;
};
type Stored = { assetId: string; assetType: string; facet: string | null };

const storageKey = (campaignId: string) => `questaria.pinned.${campaignId}`;
let counter = 0;
const windowOf = (stored: Stored): PinnedWindow => ({ ...stored, key: `w${++counter}`, minimized: false, floating: null, z: 0 });

function read(campaignId: string): PinnedWindow[] {
  try {
    const stored = JSON.parse(sessionStorage.getItem(storageKey(campaignId)) ?? "[]") as unknown;
    if (!Array.isArray(stored)) return [];
    return stored
      .filter((entry): entry is Stored => typeof entry?.assetId === "string" && typeof entry?.assetType === "string")
      .slice(0, MAX_PINNED)
      .map((entry) => windowOf({ assetId: entry.assetId, assetType: entry.assetType, facet: entry.facet ?? null }));
  } catch {
    // A damaged entry: go on without pinned windows.
    return [];
  }
}

export const usePinnedContent = defineStore("pinnedContent", () => {
  const campaignId = ref<string | null>(null);
  const windows = ref<PinnedWindow[]>([]);
  /** The docked column is collapsed to icons at the edge. */
  const collapsed = ref(false);
  /** The window open as a sheet on phones. */
  const mobileOpen = ref<string | null>(null);
  let top = 1;

  /** Shows the pinned windows of a campaign (null: none, e.g. outside campaigns). */
  function showCampaign(id: string | null): void {
    if (campaignId.value === id) return;
    campaignId.value = id;
    windows.value = id ? read(id) : [];
    mobileOpen.value = null;
  }

  watch(
    () => windows.value.map(({ assetId, assetType, facet }) => ({ assetId, assetType, facet })),
    (stored) => {
      if (!campaignId.value) return;
      try {
        sessionStorage.setItem(storageKey(campaignId.value), JSON.stringify(stored));
      } catch {
        // Without storage the pinned windows last until the page is reloaded.
      }
    },
    { deep: true },
  );

  const find = (key: string) => windows.value.find((entry) => entry.key === key);
  const isPinned = (assetId: string) => windows.value.some((entry) => entry.assetId === assetId);

  function toFront(key: string): void {
    const entry = find(key);
    if (entry) entry.z = ++top;
  }

  function restore(key: string): void {
    const entry = find(key);
    if (!entry) return;
    entry.minimized = false;
    collapsed.value = false;
    toFront(key);
  }

  /**
   * Pins content (from a peek: the peek closes). Pinned already: shown again. Beyond `MAX_PINNED`
   * the oldest minimized window goes, else the oldest.
   */
  function pin(content: { assetId: string; assetType: string; facet?: string | null }, peekKey?: number): void {
    if (peekKey !== undefined) closeContentPeek(peekKey);
    const present = windows.value.find((entry) => entry.assetId === content.assetId);
    if (present) return restore(present.key);
    track("content_pin", { track_detail: content.assetType });
    collapsed.value = false;
    windows.value.push(windowOf({ assetId: content.assetId, assetType: content.assetType, facet: content.facet ?? null }));
    if (windows.value.length > MAX_PINNED) {
      const minimized = windows.value.findIndex((entry) => entry.minimized);
      windows.value.splice(minimized >= 0 ? minimized : 0, 1);
    }
  }

  /** Shows another language version in the window; one pinned already comes to the front instead. */
  function switchTo(key: string, assetId: string): void {
    const present = windows.value.find((entry) => entry.assetId === assetId);
    if (present) return restore(present.key);
    const entry = find(key);
    if (entry) entry.assetId = assetId;
  }

  function unpin(key: string): void {
    windows.value = windows.value.filter((entry) => entry.key !== key);
    if (mobileOpen.value === key) mobileOpen.value = null;
  }

  function minimize(key: string): void {
    const entry = find(key);
    if (!entry) return;
    entry.minimized = true;
    entry.floating = null;
    if (mobileOpen.value === key) mobileOpen.value = null;
  }

  /** The window floats at this place. */
  function float(key: string, rect: PinnedRect): void {
    const entry = find(key);
    if (!entry) return;
    entry.floating = { ...rect };
    toFront(key);
  }

  function dock(key: string): void {
    const entry = find(key);
    if (entry) entry.floating = null;
  }

  const docked = computed(() => windows.value.filter((entry) => !entry.minimized && !entry.floating));
  const floating = computed(() => windows.value.filter((entry) => !entry.minimized && entry.floating));
  /** Icons at the edge: minimized windows, and the docked ones while the column is collapsed. */
  const atEdge = computed(() => windows.value.filter((entry) => entry.minimized || (collapsed.value && !entry.floating)));
  const dockOpen = computed(() => !collapsed.value && docked.value.length > 0);
  /** Room on the right the work surface leaves on the desktop: the edge once anything is pinned, plus the open column. */
  const reserved = computed(() => (windows.value.length ? EDGE_WIDTH : 0) + (dockOpen.value ? DOCK_WIDTH : 0));

  return {
    campaignId,
    windows,
    collapsed,
    mobileOpen,
    showCampaign,
    isPinned,
    pin,
    switchTo,
    unpin,
    minimize,
    restore,
    float,
    dock,
    toFront,
    docked,
    floating,
    atEdge,
    dockOpen,
    reserved,
  };
});
