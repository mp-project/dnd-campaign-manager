import { type QueryClient, useQueryClient } from "@tanstack/vue-query";
import { type Component, markRaw, reactive, ref, shallowReactive, watch } from "vue";

import type { IconName } from "@/components/base/iconNames";
import { errorMessageKey } from "@/core/api/errors";
import { useAppI18n } from "@/core/i18n";
import { useToast } from "@/core/ui/toast";
import { KINDS_SHOWN_BY_DEFAULT } from "@/modules/chronicle/model";
import { chronicleQuery } from "@/modules/chronicle/queries";
import { locationsQuery } from "@/modules/locations/queries";
import { notesQuery } from "@/modules/notes/queries";
import { storylineQuery, storylineSectionQuery, storylinesQuery } from "@/modules/storylines/queries";

import type { GameTable } from "./api";

export type ChapterId = "scene" | "pictures" | "group" | "story" | "preparation" | "notes" | "chronicle";
export type ChapterStatus = "idle" | "loading" | "ready";

type Chapter = {
  id: ChapterId;
  icon: IconName;
  load: () => Promise<{ default: Component }>;
  /** Loads what the chapter shows first into the cache; a failure is left to the chapter itself. */
  fetch?: (client: QueryClient, campaignId: string, table: GameTable) => Promise<unknown>;
};

/** The chapters of the game table in their order. Texts: `game-table.chapters.<id>`. */
export const TABLE_CHAPTERS: readonly Chapter[] = [
  {
    id: "scene",
    icon: "nav-storylines",
    load: () => import("./chapters/SceneChapter.vue"),
    fetch: (client, id, { scene }) =>
      scene
        ? Promise.all([
            client.prefetchQuery(storylineSectionQuery(id, scene.storylineId, scene.sectionId)),
            client.prefetchQuery(storylineQuery(id, scene.storylineId)),
          ])
        : client.prefetchQuery(storylinesQuery(id)),
  },
  { id: "pictures", icon: "ui-image", load: () => import("./chapters/ShowChapter.vue") },
  {
    id: "group",
    icon: "nav-gruppe",
    load: () => import("./chapters/GroupChapter.vue"),
    fetch: (client, id) => client.prefetchQuery(locationsQuery(id)),
  },
  {
    id: "story",
    icon: "ui-compass",
    load: () => import("./chapters/StoryChapter.vue"),
    fetch: (client, id) => client.prefetchQuery(storylinesQuery(id)),
  },
  { id: "preparation", icon: "ui-list", load: () => import("./chapters/PreparationChapter.vue") },
  {
    id: "notes",
    icon: "nav-notizen",
    load: () => import("./chapters/NotesChapter.vue"),
    fetch: (client, id) => client.prefetchInfiniteQuery(notesQuery(id, {})),
  },
  {
    id: "chronicle",
    icon: "ui-hourglass",
    load: () => import("./chapters/ChronicleChapter.vue"),
    fetch: (client, id, { session }) =>
      session
        ? client.prefetchInfiniteQuery(chronicleQuery(id, { sessionId: session.id, kind: [...KINDS_SHOWN_BY_DEFAULT] }))
        : Promise.resolve(),
  },
];

const WAIT_FOR_DATA_MS = 700;

/**
 * Which chapter lies open. A chapter's code and data load only when it is opened, or pointed at on
 * the bookmark (`prepare`); `status` is what its icon shows. `open` waits for the code and a moment
 * for the data, so a page turns to its content; the last one asked for wins.
 */
export function useTableChapters(campaignId: () => string | null, table: () => GameTable | null) {
  const { t } = useAppI18n();
  const toast = useToast();
  const client = useQueryClient();
  const current = ref<ChapterId>("scene");
  const wanted = ref<ChapterId>("scene");
  const components = shallowReactive<Partial<Record<ChapterId, Component>>>({});
  const status = reactive({} as Record<ChapterId, ChapterStatus>);
  const reset = () => TABLE_CHAPTERS.forEach(({ id }) => (status[id] = "idle"));
  reset();

  const codeOf = async (chapter: Chapter) => {
    components[chapter.id] ??= markRaw((await chapter.load()).default);
  };

  async function prepare(id: ChapterId): Promise<void> {
    const chapter = TABLE_CHAPTERS.find((entry) => entry.id === id)!;
    const [campaign, loaded] = [campaignId(), table()];
    if (status[id] !== "idle" || !campaign || !loaded) return;
    status[id] = "loading";
    try {
      await Promise.all([codeOf(chapter), chapter.fetch?.(client, campaign, loaded)]);
      status[id] = "ready";
    } catch (error) {
      status[id] = "idle";
      if (wanted.value === id) toast.show(t(errorMessageKey(error)), { tone: "danger" });
    }
  }

  async function open(id: ChapterId): Promise<void> {
    wanted.value = id;
    const prepared = prepare(id);
    try {
      await codeOf(TABLE_CHAPTERS.find((entry) => entry.id === id)!);
    } catch {
      wanted.value = current.value;
      return;
    }
    if (status[id] !== "ready") await Promise.race([prepared, new Promise((resolve) => setTimeout(resolve, WAIT_FOR_DATA_MS))]);
    if (wanted.value === id) current.value = id;
  }

  watch(campaignId, () => {
    reset();
    current.value = "scene";
  });
  watch(
    () => !!table(),
    (loaded) => {
      if (loaded) void open("scene");
    },
    { immediate: true },
  );

  return { current, wanted, components, status, prepare, open };
}

export type TableChapters = ReturnType<typeof useTableChapters>;
