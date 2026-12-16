import { computed } from "vue";
import { type RouteRecordRaw, useRoute } from "vue-router";

import type { DropdownItem } from "@/components/base/DropdownMenu.vue";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { useCan } from "@/core/permissions/useCan";

import { type ImportContentType, importKindOf } from "./model";

const drawer = () => import("./views/ImportDrawerPage.vue");

/**
 * The import drawer of a kind as a child route of its list (`…/importieren`, name `<list>-import`;
 * `?import=<id>` opens an import that exists, e.g. from the settings tab „Daten“).
 */
export function importRoute(contentType: ImportContentType): RouteRecordRaw {
  const kind = importKindOf(contentType);

  return { path: "importieren", name: `${kind?.list ?? contentType}-import`, component: drawer, props: { contentType } };
}

/**
 * The header menu „Übernehmen“ of a list with „Importieren …“ and „Aus meiner Bibliothek …“ (the
 * library with this campaign as where its entries go), for game master and editors of a writable
 * campaign (`menuLabel`, `menuIcon`, `menuItems` of `ListPageHeader`); empty otherwise.
 */
export function useImportMenu(contentType: ImportContentType) {
  const { t } = useAppI18n();
  const { can } = useCan();
  const route = useRoute();
  const { campaign } = useCurrentCampaign();

  return computed(() => {
    const kind = importKindOf(contentType);
    const items: DropdownItem[] =
      kind && can("importExport.import") && campaign.value && !campaign.value.readOnly
        ? [
            { heading: t("import-export.menu.heading") },
            {
              label: t("import-export.menu.import"),
              icon: "aktion-import",
              to: { name: `${kind.list}-import`, params: route.params },
              track: `import-export.open.${contentType}`,
            },
            ...(can("marketplace.adopt")
              ? [{ divider: true as const }, { heading: t("import-export.menu.libraryHeading") }, {
                  label: t("import-export.menu.library"),
                  icon: "nav-bibliothek" as const,
                  to: { name: "library", query: { ziel: campaign.value.id } },
                  track: "import-export.open.library",
                }]
              : []),
          ]
        : [];

    return { menuLabel: t("import-export.menu.label"), menuIcon: "aktion-import" as const, menuItems: items };
  });
}
