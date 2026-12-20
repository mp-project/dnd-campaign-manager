<script setup lang="ts">
/**
 * A character's sheet (`…/charaktere/:character`): the live state at its head (hit points,
 * conditions, rests) and its progress (experience or milestone, level-up), then the tabs Werte (with hit dice, resources and slots, attacks), Zauber, Inventar (purse, items), Merkmale and
 * Beschreibung, each with its own address. Its player, game master and editors get the whole sheet and change
 * single values in place (value editor); species, classes, background and their choices change in
 * the wizard over the sheet (`…/aufbau`). Other players see the group's short view.
 */
import { parseRefSegment } from "@dnd/contracts";
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import EditableValue from "@/components/base/EditableValue.vue";
import IconButton from "@/components/base/IconButton.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import StatusBadge from "@/components/base/StatusBadge.vue";
import FormSkeleton from "@/components/page/FormSkeleton.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import PageHeader from "@/components/page/PageHeader.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import CoverPicker from "@/modules/media/components/CoverPicker.vue";
import TabNav, { type TabItem } from "@/components/page/TabNav.vue";
import { errorMessageKey } from "@/core/api/errors";
import { campaignHomePath, useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useActiveNavEntry } from "@/core/navigation/navigation";
import { useAppI18n } from "@/core/i18n";
import { useCan } from "@/core/permissions/useCan";
import { editValues } from "@/core/ui/valueEditor";
import { offerPageOptions } from "@/core/ui/pageOptions";
import { membersQuery } from "@/modules/campaign-memberships/queries";
import CampaignReadOnlyNote from "@/modules/campaigns/components/CampaignReadOnlyNote.vue";

import type { FullCharacter } from "../api";
import CharacterPortrait from "../components/CharacterPortrait.vue";
import CharacterLiveState from "../components/CharacterLiveState.vue";
import CharacterProgress from "../components/CharacterProgress.vue";
import CharacterWizard from "../components/CharacterWizard.vue";
import SheetDescription from "../components/SheetDescription.vue";
import SheetFeatures from "../components/SheetFeatures.vue";
import SheetInventory from "../components/SheetInventory.vue";
import SheetResources from "../components/SheetResources.vue";
import SheetSpells from "../components/SheetSpells.vue";
import SheetValues from "../components/SheetValues.vue";
import { classLineOf } from "../model";
import { rememberCharacter, useOwnCharacters } from "../myCharacter";
import { useCharacterPortraits } from "../portraits";
import { characterQuery } from "../queries";
import { listRouteName, sheetRoute, tabOfRoute } from "../routes";
import { useCharacterPatch } from "../sheetEditing";
import { useCharacterInventory } from "../inventoryEditing";
import { useCharacterProgress } from "../progressEditing";
import { useCharacterState } from "../stateEditing";

const { t } = useAppI18n();
const route = useRoute();
const { role } = useCan();
const { campaign, campaignId, segment } = useCurrentCampaign();

const area = computed(() => (route.meta.area === "player" ? "player" : "campaign"));
const characterId = computed(() => (typeof route.params.character === "string" ? (parseRefSegment(route.params.character)?.id ?? null) : null));
const tab = computed(() => tabOfRoute(route.name));

const loaded = useCampaignQuery(campaignId, (id) => characterQuery(id, characterId.value ?? ""), () => !!characterId.value);
const character = computed(() => loaded.data.value ?? null);
const full = computed((): FullCharacter | null => {
  const value = character.value;
  // Vue's ref unwrapping rewrites the recursive JSON values of resolved features into a type of its own.
  return value?.view === "FULL" ? (value as FullCharacter) : null;
});
/** Names of species, background and classes: the full view carries them apart, the group view flat. */
const named = computed(() => {
  const value = character.value;
  return !value ? null : value.view === "FULL" ? value.named : value;
});
const members = useCampaignQuery(campaignId, (id) => membersQuery(id));
const portraitOf = useCharacterPortraits(
  campaignId,
  computed(() => (character.value ? [character.value.assetId] : [])),
);
/** The portrait is the character's cover, changed by whoever may change the character. */
const portraitOpen = ref(false);
const playerName = computed(() => {
  const id = character.value?.playerId;
  if (!id) return t("characters.noPlayer");
  return members.data.value?.data.find((member) => member.userId === id)?.displayName ?? t("characters.unknownPlayer");
});

/** Whoever gets the whole sheet may change it, while the campaign and the character are writable. */
const editable = computed(() => !!full.value && full.value.status !== "ARCHIVED" && !campaign.value?.readOnly);
const editing = useCharacterPatch(campaignId, full);
const live = useCharacterState(campaignId, full);
const inventory = useCharacterInventory(campaignId, full);
const progress = useCharacterProgress(campaignId, full);

const at = (target: Parameters<typeof sheetRoute>[3], query?: Record<string, string>) =>
  sheetRoute(area.value, segment.value ?? "", characterId.value ?? "", target, query);
const tabs = computed<TabItem[]>(() => [
  { id: "values", label: t("characters.tabs.values"), fanIcon: "ui-shield", to: at("values") },
  ...(full.value && (full.value.computed.spellcasting.length || full.value.computed.spells.length || full.value.computed.itemSpells.length)
    ? [{ id: "spells", label: t("characters.tabs.spells"), fanIcon: "nav-zauber" as const, to: at("spells") }]
    : []),
  { id: "inventory", label: t("characters.tabs.inventory"), fanIcon: "orig-truhe", to: at("inventory") },
  { id: "features", label: t("characters.tabs.features"), fanIcon: "ui-sparkle", to: at("features") },
  { id: "description", label: t("characters.tabs.description"), fanIcon: "orig-beschreibung", to: at("description") },
]);
/**
 * In the player view one's own character is "Mein Charakter": the navigation marks it, the browser
 * remembers it for the next visit, and with several own characters the head switches between them.
 */
const router = useRouter();
// Told by the cached list, so the mark stays put while another character's sheet loads.
const { characters: list, own } = useOwnCharacters(() => (area.value === "player" ? campaignId.value : null));
const mine = computed(() => area.value === "player" && own.value.some((row) => row.id === characterId.value));
useActiveNavEntry(() => (area.value === "player" && list.data.value ? (mine.value ? "player-my-character" : "player-characters") : null));
watch(
  () => (mine.value ? character.value?.id : null),
  (id) => {
    if (id && campaignId.value) rememberCharacter(campaignId.value, id);
  },
  { immediate: true },
);
const switchOptions = computed(() => own.value.map((row) => ({ value: row.id, label: row.name })));
const switchTo = computed({
  get: () => characterId.value ?? "",
  set: (id: string) => void router.push(sheetRoute("player", segment.value ?? "", id, tab.value === "build" || tab.value === "spells" ? "values" : tab.value)),
});

const listTo = computed(() => ({ name: listRouteName(area.value), params: { campaign: segment.value ?? "" } }));
const breadcrumb = computed(() => [
  { label: campaign.value?.name ?? "", to: campaign.value ? campaignHomePath(campaign.value) : "/dashboard" },
  ...(mine.value ? [] : [{ label: area.value === "player" ? t("characters.nav.group") : t("characters.title"), to: listTo.value }]),
  { label: character.value?.name ?? "…" },
]);
const subtitle = computed(() => {
  const value = named.value;
  if (!value) return "";
  return [
    playerName.value,
    value.species?.name,
    classLineOf(value) || null,
    value.level ? t("characters.sheet.levelOf", { level: value.level }) : null,
  ]
    .filter(Boolean)
    .join(" · ");
});

function editName(anchor: HTMLElement): void {
  const current = full.value;
  if (!current) return;
  editValues(anchor, {
    title: t("characters.fields.name"),
    fields: [
      { key: "name", label: t("characters.fields.name"), type: "text", value: current.name, required: true },
      { key: "summary", label: t("characters.fields.summary"), type: "text", value: current.summary ?? "" },
    ],
    onSave: (values) => editing.patch({ name: String(values.name).trim(), summary: String(values.summary).trim() || null }),
  });
}
offerPageOptions("action", () =>
  editable.value ? [{ id: "build", label: t("characters.sheet.changeBuild"), icon: "aktion-bearbeiten", to: at("build") }] : [],
);
</script>

<template>
  <SkeletonSwitch
    v-if="loaded.isPending.value"
    loading
  >
    <template #skeleton>
      <FormSkeleton />
    </template>
  </SkeletonSwitch>
  <InfoNote
    v-else-if="loaded.isError.value || !character"
    tone="danger"
  >
    {{ t(errorMessageKey(loaded.error.value)) }}
  </InfoNote>
  <template v-else>
    <PageHeader
      :title="character.name"
      :subtitle="subtitle"
      :breadcrumb="breadcrumb"
    >
      <template #icon>
        <button
          v-if="editable"
          type="button"
          class="shrink-0 cursor-pointer rounded-control hover:ring-2 hover:ring-gold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
          :aria-label="t('characters.portrait.change')"
          :title="t('characters.portrait.change')"
          @click="portraitOpen = true"
        >
          <CharacterPortrait
            :campaign-id="campaignId ?? ''"
            :name="character.name"
            :cover="portraitOf(character.assetId)"
            :size="56"
          />
        </button>
        <CharacterPortrait
          v-else
          :campaign-id="campaignId ?? ''"
          :name="character.name"
          :cover="portraitOf(character.assetId)"
          :size="56"
        />
      </template>
      <template
        v-if="full"
        #title-extra
      >
        <EditableValue
          v-if="editable"
          :label="t('characters.sheet.editName')"
          class="ml-1 align-middle"
          @edit="editName"
        >
          <span class="meta">{{ t("characters.sheet.edit") }}</span>
        </EditableValue>
        <StatusBadge
          v-if="full.status !== 'ACTIVE'"
          :status="full.status"
          class="ml-2"
        />
      </template>
      <template
        v-if="editable || (mine && own.length > 1)"
        #actions
      >
        <SelectInput
          v-if="mine && own.length > 1"
          v-model="switchTo"
          :options="switchOptions"
          icon="nav-mein-charakter"
          :aria-label="t('characters.mine.switch')"
          class="hidden w-64 md:block"
        />
        <BaseButton
          v-if="editable"
          variant="primary"
          icon="aktion-bearbeiten"
          :to="at('build')"
        >
          {{ t("characters.sheet.changeBuild") }}
        </BaseButton>
      </template>
      <template
        v-if="editable"
        #mobile-actions
      >
        <!-- Phones: the head has no room for the label beside the name. -->
        <IconButton
          icon="aktion-bearbeiten"
          :label="t('characters.sheet.changeBuild')"
          :to="at('build')"
          variant="primary"
        />
      </template>
    </PageHeader>
    <!-- Phones: the switcher on its own line, the head has no room beside the name. -->
    <SelectInput
      v-if="mine && own.length > 1"
      v-model="switchTo"
      :options="switchOptions"
      icon="nav-mein-charakter"
      :aria-label="t('characters.mine.switch')"
      class="mb-4 md:hidden"
    />
    <ModalDialog
      v-if="editable && campaignId"
      v-model="portraitOpen"
      :title="t('characters.portrait.title')"
    >
      <p class="mb-3 text-ink-2">
        {{ t("characters.portrait.hint") }}
      </p>
      <CoverPicker
        :campaign-id="campaignId"
        :asset-id="character.assetId"
        :default-alt="character.name"
      />
    </ModalDialog>
    <CampaignReadOnlyNote class="mb-4" />
    <p
      v-if="character.summary"
      class="mb-4 text-ink-2"
    >
      {{ character.summary }}
    </p>

    <template v-if="full">
      <CharacterLiveState
        :character="full"
        :editing="live"
      />
      <CharacterProgress
        :campaign-id="campaignId ?? ''"
        :character="full"
        :progress="progress"
        :choices-to="at('build', { schritt: 'choices' })"
      />
      <!-- The tabs stay at the top while a long tab scrolls (from md; phones have little height). -->
      <!-- -top-1: over the work area's own padding, so nothing shows above the bar. -->
      <div class="mb-5 bg-parchment md:sticky md:-top-1 md:z-20 md:pt-3">
        <TabNav
          :tabs="tabs"
          :label="t('characters.tabs.label')"
        />
      </div>
      <SheetFeatures
        v-if="tab === 'features'"
        :character="full"
        :choose-to="editable ? at('build', { schritt: 'choices' }) : null"
      />
      <SheetSpells
        v-else-if="tab === 'spells'"
        :campaign-id="campaignId ?? ''"
        :character="full"
        :editing="live"
      />
      <SheetInventory
        v-else-if="tab === 'inventory'"
        :campaign-id="campaignId ?? ''"
        :character="full"
        :inventory="inventory"
        :editing="live"
      />
      <SheetDescription
        v-else-if="tab === 'description'"
        :character="full"
        :editable="editable"
        :sees-gm-notes="role !== 'PLAYER'"
      />
      <template v-else>
        <SheetResources
          :character="full"
          :editing="live"
        />
        <SheetValues
          :character="full"
          :editable="editable"
        />
      </template>
      <InfoNote
        v-if="tab !== 'features' && full.choices.some((choice) => choice.open)"
        class="mt-6"
      >
        {{ t("characters.sheet.openChoices", full.choices.filter((choice) => choice.open).length, { count: full.choices.filter((choice) => choice.open).length }) }}
        <RouterLink
          v-if="editable"
          :to="at('build', { schritt: 'choices' })"
          class="ml-1 underline"
        >
          {{ t("characters.sheet.choose") }}
        </RouterLink>
      </InfoNote>
      <CharacterWizard
        v-if="tab === 'build' && editable"
        :key="full.id"
        :character="full"
        :close-to="at('values')"
        :saved-to="() => at('values')"
        :initial-step="typeof route.query.schritt === 'string' ? route.query.schritt : undefined"
      />
    </template>
    <section
      v-else
      class="card-sunk p-5"
    >
      <p class="text-ink-2">
        {{ t("characters.groupView") }}
      </p>
    </section>
  </template>
</template>
