import { useQueries } from "@tanstack/vue-query";
import { computed, watchEffect } from "vue";

import { useCampaignInfiniteQuery } from "@/core/campaign/campaignQuery";
import { useFormat } from "@/core/i18n/format";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { backgroundsQuery } from "@/modules/backgrounds/queries";
import { useClassFormat } from "@/modules/classes/format";
import { classesQuery } from "@/modules/classes/queries";
import type { AssetCover } from "@/modules/media/api";
import { assetCoversQuery } from "@/modules/media/queries";
import { useSpeciesFormat } from "@/modules/species/format";
import { speciesListQuery } from "@/modules/species/queries";

/** A species, class or background to choose, by its asset; `facts` are its key values in a few words. */
export type BuildOption = { assetId: string; name: string; summary: string | null; facts: string[] };
export type OptionKind = "species" | "classes" | "background";

type Row = { assetId: string; name: string; summary: string | null; selectable: boolean };
type Page<T> = { data: T[] };

/** Everything the campaign offers of one kind, by name, with its pictures; all pages are loaded. */
export function useBuildOptions(kind: OptionKind, campaignId: () => string | null) {
  const { list } = useFormat();
  const rules = useRuleLabels();
  const speciesFormat = useSpeciesFormat();
  const classFormat = useClassFormat();

  const option = (row: Row, facts: (string | null)[]): BuildOption => ({
    assetId: row.assetId,
    name: row.name,
    summary: row.summary,
    facts: facts.filter((fact): fact is string => !!fact),
  });
  function load() {
    if (kind === "species") {
      const query = useCampaignInfiniteQuery(campaignId, (id) => speciesListQuery(id, {}));
      return {
        query,
        options: () =>
          rowsOf(query.data.value?.pages).map((row) =>
            option(row, [
              speciesFormat.sizes(row.sizes.map((size, displayOrder) => ({ size, isDefault: false, displayOrder }))),
              row.speed ? speciesFormat.feet(row.speed) : null,
            ]),
          ),
      };
    }
    if (kind === "classes") {
      const query = useCampaignInfiniteQuery(campaignId, (id) => classesQuery(id, {}));
      return {
        query,
        options: () =>
          rowsOf(query.data.value?.pages).map((row) => option(row, [classFormat.hitDie(row.hitDie), classFormat.primaryAbilities(row.primaryAbilities)])),
      };
    }
    const query = useCampaignInfiniteQuery(campaignId, (id) => backgroundsQuery(id, {}));
    return {
      query,
      options: () => rowsOf(query.data.value?.pages).map((row) => option(row, [list(row.skills.map(rules.skill))])),
    };
  }
  const { query, options } = load();
  watchEffect(() => {
    if (query.hasNextPage.value && !query.isFetchingNextPage.value && !query.isError.value) void query.fetchNextPage();
  });

  const pages = computed(() => (query.data.value?.pages ?? []) as Page<Row>[]);
  const covers = useQueries({
    queries: computed(() =>
      campaignId() ? pages.value.map((page) => assetCoversQuery(campaignId()!, page.data.map((row) => row.assetId))) : [],
    ),
  });

  return {
    options: computed(() => options().sort((a, b) => a.name.localeCompare(b.name))),
    coverOf: (assetId: string): AssetCover | null => {
      for (const page of covers.value) {
        const cover = page.data?.get(assetId);
        if (cover) return cover;
      }
      return null;
    },
    loading: computed(() => query.isPending.value),
    error: computed(() => query.error.value),
  };
}

function rowsOf<T extends Row>(pages: readonly Page<T>[] | undefined): T[] {
  return (pages ?? []).flatMap((page) => page.data).filter((row) => row.selectable);
}

export type BuildOptions = ReturnType<typeof useBuildOptions>;
