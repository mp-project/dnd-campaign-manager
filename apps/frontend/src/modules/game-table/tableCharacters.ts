import { useQueryClient } from "@tanstack/vue-query";
import { type Component, computed, markRaw, ref, shallowRef, watch } from "vue";

import { errorMessageKey } from "@/core/api/errors";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { closeAllContentPeeks } from "@/core/content/contentPeek";
import { useAppI18n } from "@/core/i18n";
import { useToast } from "@/core/ui/toast";
import { useCharacterPortraits } from "@/modules/characters/portraits";
import { characterQuery, charactersQuery } from "@/modules/characters/queries";
import type { AssetCover } from "@/modules/media/api";

import type { TableChapters } from "./chapters";

export type TableCharacter = { id: string; assetId: string; name: string; player: string; cover: AssetCover | null };

const WAIT_FOR_DATA_MS = 700;

/**
 * The players' characters at the table, each with a bookmark (or a place in the wheel), and the one
 * lying open instead of the chapter. Like a chapter, code and data load when it is pointed at or
 * opened; opening a chapter closes it.
 */
export function useTableCharacters(
  campaignId: () => string | null,
  options: { playing: () => boolean; playerName: (userId: string) => string | undefined; chapters: TableChapters },
) {
  const { t } = useAppI18n();
  const toast = useToast();
  const client = useQueryClient();
  const list = useCampaignQuery(campaignId, (id) => charactersQuery(id), options.playing);
  const played = computed(() =>
    (list.data.value ?? []).flatMap((row) => (row.playerId && (row.view !== "FULL" || row.status === "ACTIVE") ? [{ ...row, playerId: row.playerId }] : [])),
  );
  const coverOf = useCharacterPortraits(
    computed(() => campaignId()),
    computed(() => played.value.map((row) => row.assetId)),
  );
  const entries = computed<TableCharacter[]>(() =>
    played.value
      .map((row) => ({ id: row.id, assetId: row.assetId, name: row.name, player: options.playerName(row.playerId) ?? "", cover: coverOf(row.assetId) }))
      .sort((left, right) => left.name.localeCompare(right.name)),
  );

  const component = shallowRef<Component | null>(null);
  const wanted = ref<string | null>(null);
  const openId = ref<string | null>(null);
  const open = computed(() => entries.value.find((entry) => entry.id === openId.value) ?? null);

  const codeOf = async () => {
    component.value ??= markRaw((await import("@/modules/characters/components/CharacterSpread.vue")).default);
  };
  /** A failed request is left to the opened character itself. */
  async function prepare(id: string): Promise<void> {
    const campaign = campaignId();
    if (campaign) await Promise.all([codeOf(), client.prefetchQuery(characterQuery(campaign, id))]);
  }
  function close(): void {
    wanted.value = null;
    openId.value = null;
  }
  /** Opens a character, or closes it when it lies open already. */
  async function toggle(id: string): Promise<void> {
    closeAllContentPeeks();
    if (openId.value === id) return close();
    wanted.value = id;
    try {
      await codeOf();
      await Promise.race([prepare(id), new Promise((resolve) => setTimeout(resolve, WAIT_FOR_DATA_MS))]);
    } catch (error) {
      if (wanted.value === id) wanted.value = null;
      toast.show(t(errorMessageKey(error)), { tone: "danger" });
      return;
    }
    if (wanted.value === id) openId.value = id;
  }

  // At once, so that chapter and character change in one turn of the leaf.
  watch(options.chapters.current, close, { flush: "sync" });
  watch(campaignId, close);
  /** Choosing the chapter that lies below the character only closes the character. */
  const chapters: TableChapters = {
    ...options.chapters,
    open: (id) => {
      wanted.value = null;
      if (id === options.chapters.current.value) close();
      return options.chapters.open(id);
    },
  };

  return { entries, open, wanted, component, prepare, toggle, close, chapters };
}

export type TableCharacters = ReturnType<typeof useTableCharacters>;
