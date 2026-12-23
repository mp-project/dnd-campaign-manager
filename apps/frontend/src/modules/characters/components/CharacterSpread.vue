<script setup lang="ts">
/**
 * A character at the game table: on two pages what counts in play on the left and the tabs on the
 * right, each page scrolling for itself; without pages (`double` off) one below the other or, in a wide container, beside each other.
 * Changes go through the same commands as on the sheet, which the head leads to.
 */
import { computed, ref } from "vue";
import { useRoute } from "vue-router";

import IconButton from "@/components/base/IconButton.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import TabNav from "@/components/page/TabNav.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import type { AssetCover } from "@/modules/media/api";

import type { FullCharacter } from "../api";
import { useCharacterInventory } from "../inventoryEditing";
import { useCharacterProgress } from "../progressEditing";
import { characterQuery } from "../queries";
import { type SheetTab, sheetRoute } from "../routes";
import { sheetTabs } from "../sheetTabs";
import { useCharacterState } from "../stateEditing";
import CharacterBanner from "./CharacterBanner.vue";
import CharacterCombat from "./CharacterCombat.vue";
import CharacterTabPanel from "./CharacterTabPanel.vue";

const props = defineProps<{
  campaignId: string;
  characterId: string;
  cover: AssetCover | null;
  /** The player's name. */
  player: string;
  double?: boolean;
}>();

const { t } = useAppI18n();
const route = useRoute();
const { campaign } = useCurrentCampaign();
const loaded = useCampaignQuery(() => props.campaignId, (id) => characterQuery(id, props.characterId));
const full = computed((): FullCharacter | null => {
  const value = loaded.data.value;
  return value?.view === "FULL" ? (value as FullCharacter) : null;
});
const editable = computed(() => !!full.value && full.value.status !== "ARCHIVED" && !campaign.value?.readOnly);
const campaignRef = computed(() => props.campaignId);
const live = useCharacterState(campaignRef, full);
const inventory = useCharacterInventory(campaignRef, full);
const progress = useCharacterProgress(campaignRef, full);

const tab = ref<SheetTab>("inventory");
const tabs = computed(() => sheetTabs(full.value).map(({ id, label }) => ({ id, label: t(label) })));
const sheetTo = (target?: SheetTab, query?: Record<string, string>) =>
  sheetRoute("campaign", route.params.campaign as string, props.characterId, target, query);
const choicesTo = computed(() => sheetTo("build", { schritt: "choices" }));
const spellsTo = computed(() => sheetTo("build", { schritt: "spells" }));
</script>

<template>
  <article
    class="min-w-0"
    :class="double ? 'grid h-full grid-cols-2' : 'grid gap-5 @4xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] @4xl:items-start'"
    :aria-label="full?.name"
  >
    <div :class="double && 'scroll-thin-light min-h-0 overflow-x-hidden overflow-y-auto px-10 pb-3'">
      <CharacterBanner
        v-if="full"
        class="mb-4"
        compact
        :campaign-id="campaignId"
        :character="full"
        :cover="cover"
        :player="player"
        :progress="progress"
        :choices-to="choicesTo"
      >
        <template #name>
          <IconButton
            icon="aktion-ansehen"
            size="sm"
            class="align-middle text-parchment! hover:bg-navy-800!"
            :label="t('characters.actions.view')"
            :to="sheetTo()"
            data-track="characters.spread.sheet"
          />
          <slot name="actions" />
        </template>
      </CharacterBanner>
      <InfoNote
        v-if="loaded.isError.value && !full"
        tone="danger"
      >
        {{ t(errorMessageKey(loaded.error.value)) }}
      </InfoNote>
      <Skeleton
        v-else-if="!full"
        shape="block"
        height="16rem"
      />
      <CharacterCombat
        v-else
        :character="full"
        :editable="editable"
        :live="live"
      />
    </div>
    <div
      v-if="full"
      :class="double ? 'flex min-h-0 min-w-0 flex-col px-10' : 'min-w-0'"
    >
      <TabNav
        v-model="tab"
        :tabs="tabs"
        :label="t('characters.tabs.label')"
        variant="compact"
        class="shrink-0"
      />
      <div :class="double && 'scroll-thin-light -mr-4 min-h-0 flex-1 overflow-x-hidden overflow-y-auto pr-4 pb-3'">
        <CharacterTabPanel
          :tab="tab"
          :campaign-id="campaignId"
          :character="full"
          :editable="editable"
          :live="live"
          :inventory="inventory"
          :choices-to="choicesTo"
          :spells-to="spellsTo"
        />
      </div>
    </div>
  </article>
</template>
