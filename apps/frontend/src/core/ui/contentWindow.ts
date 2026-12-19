/**
 * The content window beside a list: overview and editor of one content, opened as child routes of
 * the list. It stays open while the list is used; choosing another entry exchanges what it shows.
 * Every route mounts an `EditorDrawer` of its own, so this module tells one that another takes over
 * in the same moment (`useContentWindow`): then nothing slides out or in, only the contents change.
 */
import { computed, nextTick, onBeforeUnmount, shallowRef } from "vue";
import { type RouteLocationNamedRaw, useRoute } from "vue-router";

/** How a window gives way to the next one: another tab of the same content, or another content. */
export type WindowExchange = "tab" | "content";

type Shown = {
  /** The path of the content's overview: the same for both tabs. */
  content: string;
  /** The list it belongs to. */
  list: string;
  /** An editor that has just stored a new content: its editor goes on with it. */
  stored: () => boolean;
};

const shown = shallowRef<Shown | null>(null);
let leaving: Shown | null = null;
/** The editor section last open, for the next content of the same list. */
let lastSection: { list: string; section: string } | null = null;

const exchangeOf = (before: Shown, next: Shown): WindowExchange =>
  before.content === next.content || before.stored() ? "tab" : "content";

/** Registers the calling drawer as the window that stands now. */
export function useContentWindow(own: Shown) {
  const before = shown.value ?? leaving;
  const arrival = before ? exchangeOf(before, own) : null;
  if (!before || before.list !== own.list) lastSection = null;
  shown.value = own;

  onBeforeUnmount(() => {
    if (shown.value !== own) return;
    shown.value = null;
    leaving = own;
    void nextTick(() => {
      if (leaving === own) leaving = null;
    });
  });

  return {
    /** How it took over from the window before; null when it opens. */
    arrival,
    /** How the next window takes over from it; null when it closes. Known once it is unmounted. */
    departure: (): WindowExchange | null => (shown.value && shown.value !== own ? exchangeOf(own, shown.value) : null),
    sectionBefore: () => (lastSection?.list === own.list ? lastSection.section : null),
    rememberSection: (section: string) => {
      lastSection = { list: own.list, section };
    },
  };
}

type EntryRoute<Row> = (row: Row) => RouteLocationNamedRaw;

/** Entries a player sees or that are archived have no editor. */
function hasEditor(row: object): boolean {
  const { view, status } = row as { view?: unknown; status?: unknown };
  return (view === undefined || view === "FULL") && status !== "ARCHIVED";
}

/**
 * Where a click on an entry of a list leads: its overview, or its editor while the window shows one
 * (the tab stays). With the window open the entry replaces the history entry, so closing and the
 * browser's back button lead to the list.
 */
export function useEntryRoute<Row extends object>(view: EntryRoute<Row>, edit: EntryRoute<Row>): EntryRoute<Row> {
  const route = useRoute();
  const open = computed(() => shown.value !== null);
  return (row) => {
    const editor = edit(row);
    const to = route.name === editor.name && hasEditor(row) ? editor : view(row);
    return open.value ? { ...to, replace: true } : to;
  };
}
