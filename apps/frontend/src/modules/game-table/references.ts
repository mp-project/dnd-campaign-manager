import { useQuery } from "@tanstack/vue-query";
import { computed } from "vue";

import type { IconName } from "@/components/base/iconNames";
import { useContentOpener } from "@/core/content/contentOpener";
import { useAppI18n } from "@/core/i18n";
import type { FullSession } from "@/modules/sessions/api";
import { storylineSectionQuery } from "@/modules/storylines/queries";

import type { GameTable } from "./api";

export type TableReference = {
  assetId: string;
  assetType: string;
  name: string;
  icon: IconName;
  /** The kind's name in the plural. */
  kind: string;
  /** Named by the current scene; the others were prepared for the session. */
  inScene: boolean;
  open: () => void;
};

const NOT_LINKED = new Set(["STORYLINE", "STORYLINE_SECTION", "PLAYLIST", "SOUND"]);

/** The content at hand beside the scene, each once: what the current scene names, then what was prepared for the session. */
export function useTableReferences(campaignId: () => string | null, table: () => GameTable | null, session: () => FullSession | null) {
  const { t } = useAppI18n();
  const opener = useContentOpener();
  const section = useQuery(
    computed(() => ({
      ...storylineSectionQuery(campaignId() ?? "", table()?.scene?.storylineId ?? "", table()?.scene?.sectionId ?? ""),
      enabled: !!campaignId() && !!table()?.scene,
    })),
  );
  return computed<TableReference[]>(() => {
    const current = session();
    const prepared = (current?.preparedAssetIds ?? []).flatMap((id) => current?.references.find((entry) => entry.assetId === id) ?? []);
    const named = table()?.scene ? (section.data.value?.references ?? []) : [];
    const seen = new Set<string>();
    return [...named, ...prepared].flatMap((entry, index) => {
      const asset = { id: entry.assetId, assetType: entry.assetType };
      if (seen.has(entry.assetId) || NOT_LINKED.has(entry.assetType) || !opener.canOpen(asset)) return [];
      seen.add(entry.assetId);
      const kind = opener.kindOf(entry);
      return [
        {
          assetId: entry.assetId,
          assetType: entry.assetType,
          name: entry.name,
          icon: kind?.icon ?? ("ui-link" as const),
          kind: kind ? t(kind.label) : "",
          inScene: index < named.length,
          open: () => opener.open(asset),
        },
      ];
    });
  });
}
