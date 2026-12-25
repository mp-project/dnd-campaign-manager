import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed } from "vue";
import { type RouteRecordRaw, useRoute, useRouter } from "vue-router";

import type { DropdownItem } from "@/components/base/DropdownMenu.vue";
import { campaignKey } from "@/core/api/queryClient";
import { useCurrentCampaign, useRuleset } from "@/core/campaign/campaign";
import { openLibraryCopy } from "@/core/campaign/libraryCopyRequest";
import { useAppI18n } from "@/core/i18n";
import { useCan } from "@/core/permissions/useCan";
import { useToast } from "@/core/ui/toast";

import { type OfficialContentKind, startOfficialContent, type TranslatableAssetType } from "./api";
import { useImportErrorText } from "./errors";
import { type ImportContentType, importKindOf, importRouteName } from "./model";
import { openOfficialPick } from "./officialPickRequest";
import { openTranslationFile, type TranslationFileRequest } from "./translationFileRequest";

const drawer = () => import("./views/ImportDrawerPage.vue");

/** The content kind of each list, for copying that kind from the library and its translation files. */
const ASSET_TYPES: Partial<Record<ImportContentType | OfficialContentKind, TranslatableAssetType>> = {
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
  classes: "CLASS",
  species: "SPECIES",
};

const OFFICIAL_KINDS = [
  "classes",
  "species",
  "backgrounds",
  "feats",
  "spells",
  "spell-lists",
  "items",
  "monsters",
] as const satisfies readonly OfficialContentKind[];

/**
 * The import drawer of a kind as a child route of its list (`…/importieren`, name `<list>-import`;
 * `?import=<id>` opens an import that exists, e.g. from the settings tab „Daten“).
 */
export function importRoute(contentType: ImportContentType): RouteRecordRaw {
  const kind = importKindOf(contentType);

  return {
    path: kind && "path" in kind ? kind.path : "importieren",
    name: kind ? importRouteName(kind) : `${contentType}-import`,
    component: drawer,
    props: { contentType },
  };
}

/**
 * Starts taking over the official content of the campaign's ruleset (one kind of it, or all) and
 * opens the import in the drawer of the Daten tab, where it is checked before anything is written.
 */
export function useOfficialContent() {
  const { campaignId } = useCurrentCampaign();
  const route = useRoute();
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();
  const errorText = useImportErrorText();

  return useMutation({
    mutationFn: (choice: { kind?: OfficialContentKind; assetIds?: string[] } = {}) => startOfficialContent(campaignId.value as string, choice),
    onSuccess: (row) => {
      void queryClient.invalidateQueries({ queryKey: campaignKey(campaignId.value as string, "imports") });
      void router.push({ name: "campaign-settings-data-import", params: { campaign: route.params.campaign }, query: { import: row.id } });
    },
    onError: (error) => toast.show(errorText(error), { tone: "danger" }),
  });
}

/**
 * The header menu „Übernehmen“ of a list, for game master and editors of a writable campaign
 * (`menuLabel`, `menuIcon`, `menuItems` of `ListPageHeader`, empty otherwise): the kind from the
 * ruleset's official content, whole or chosen pieces of it, „Importieren …“ for kinds a file brings on their own, „Aus meiner
 * Bibliothek …“ (the library with this campaign as where its entries go) and the translation files.
 * `more` are the module's own ways to import, below „Importieren …“.
 */
export function useImportMenu(contentType: ImportContentType | OfficialContentKind, more: () => readonly DropdownItem[] = () => []) {
  const { t } = useAppI18n();
  const { can } = useCan();
  const route = useRoute();
  const { campaign } = useCurrentCampaign();
  const official = useOfficialContent();
  const ruleset = useRuleset(() => campaign.value?.rulesetId);
  const kind = importKindOf(contentType);
  const officialKind = OFFICIAL_KINDS.find((known) => known === contentType);
  const assetType = ASSET_TYPES[contentType];

  const translationFile = (mode: TranslationFileRequest["mode"], type: TranslatableAssetType) => () => {
    if (campaign.value) openTranslationFile({ campaignId: campaign.value.id, mode, assetType: type });
  };

  const items = computed<DropdownItem[]>(() => {
    const open = campaign.value;
    if (!open || open.readOnly || !can("importExport.import")) return [];
    const groups: DropdownItem[][] = [];

    if (officialKind && open.kind === "CAMPAIGN") {
      groups.push([
        { heading: t("import-export.menu.officialHeading") },
        {
          label: t("import-export.menu.official", { ruleset: ruleset.data.value?.name ?? "" }),
          icon: "nav-regelwerk",
          action: () => official.mutate({ kind: officialKind }),
          track: `import-export.official.${officialKind}`,
        },
        {
          label: t("import-export.menu.officialPick"),
          icon: "nav-regelwerk",
          action: () => openOfficialPick({ campaignId: open.id, kind: officialKind }),
          track: `import-export.officialPick.${officialKind}`,
        },
      ]);
    }
    if (kind) {
      groups.push([
        { heading: t("import-export.menu.heading") },
        {
          label: t("import-export.menu.import"),
          icon: "aktion-import",
          to: { name: importRouteName(kind), params: route.params },
          track: `import-export.open.${contentType}`,
        },
        ...more(),
      ]);
    }
    if (assetType && open.kind === "CAMPAIGN" && can("marketplace.adopt")) {
      groups.push([
        { heading: t("import-export.menu.libraryHeading") },
        {
          label: t("import-export.menu.library"),
          icon: "nav-bibliothek",
          action: () => openLibraryCopy({ mode: "fromLibrary", campaign: open, assetType }),
          track: "import-export.open.library",
        },
      ]);
    }
    if (assetType) {
      groups.push([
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
      ]);
    }

    return groups.flatMap((group, index) => (index === 0 ? group : [{ divider: true as const }, ...group]));
  });

  return computed(() => ({ menuLabel: t("import-export.menu.label"), menuIcon: "aktion-import" as const, menuItems: items.value }));
}
