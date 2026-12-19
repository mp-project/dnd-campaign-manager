import { computed } from "vue";
import { type RouteRecordRaw, useRoute } from "vue-router";

import type { DropdownItem } from "@/components/base/DropdownMenu.vue";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { openLibraryCopy } from "@/core/campaign/libraryCopyRequest";
import { useAppI18n } from "@/core/i18n";
import { useCan } from "@/core/permissions/useCan";

import type { TranslatableAssetType } from "./api";
import { type ImportContentType, importKindOf } from "./model";
import { openTranslationFile, type TranslationFileRequest } from "./translationFileRequest";

const drawer = () => import("./views/ImportDrawerPage.vue");

/** The content kind of each list's imports, for copying that kind from the library. */
const ASSET_TYPES: Partial<Record<ImportContentType, TranslatableAssetType>> = {
  locations: "LOCATION",
  npcs: "NPC",
  factions: "FACTION",
  monsters: "MONSTER",
  quests: "QUEST",
  encounters: "ENCOUNTER",
  items: "ITEM",
  spells: "SPELL",
  "spell-lists": "SPELL_LIST",
  feats: "FEAT",
  backgrounds: "BACKGROUND",
};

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
 * library with this campaign as where its entries go) and the translation files of the kind, for game
 * master and editors of a writable campaign (`menuLabel`, `menuIcon`, `menuItems` of `ListPageHeader`); empty otherwise.
 */
export function useImportMenu(contentType: ImportContentType) {
  const { t } = useAppI18n();
  const { can } = useCan();
  const route = useRoute();
  const { campaign } = useCurrentCampaign();

  const translationFile = (mode: TranslationFileRequest["mode"], assetType: TranslatableAssetType) => () => {
    if (campaign.value) openTranslationFile({ campaignId: campaign.value.id, mode, assetType });
  };
  const translationItems = (assetType: TranslatableAssetType | undefined): DropdownItem[] =>
    assetType
      ? [
          { divider: true },
          { heading: t("import-export.translations.menuHeading") },
          {
            label: t("import-export.translations.menuExport"),
            icon: "aktion-export",
            action: translationFile("export", assetType),
            track: "content.translation.file.export",
          },
          {
            label: t("import-export.translations.menuImport"),
            icon: "aktion-import",
            action: translationFile("import", assetType),
            track: "content.translation.file.import",
          },
        ]
      : [];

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
            ...(can("marketplace.adopt") && campaign.value.kind === "CAMPAIGN" && ASSET_TYPES[contentType]
              ? [{ divider: true as const }, { heading: t("import-export.menu.libraryHeading") }, {
                  label: t("import-export.menu.library"),
                  icon: "nav-bibliothek" as const,
                  action: () => {
                    const open = campaign.value;
                    if (open) openLibraryCopy({ mode: "fromLibrary", campaign: open, assetType: ASSET_TYPES[contentType] as string });
                  },
                  track: "import-export.open.library",
                }]
              : []),
            ...translationItems(ASSET_TYPES[contentType]),
          ]
        : [];

    return { menuLabel: t("import-export.menu.label"), menuIcon: "aktion-import" as const, menuItems: items };
  });
}
