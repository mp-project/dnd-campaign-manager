<script setup lang="ts">
/** Any scene of any storyline to go on with, beside the planned ways: searched by name, per storyline under its acts. */
import { computed, ref } from "vue";

import Badge from "@/components/base/Badge.vue";
import Icon from "@/components/base/Icon.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextInput from "@/components/base/TextInput.vue";
import ListSkeleton from "@/components/data/ListSkeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import EmptyState from "@/components/page/EmptyState.vue";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { foldText } from "@/core/search/settledTerm";
import { actGroupsOf, sectionLookOf } from "@/modules/storylines/model";
import { storylinesQuery } from "@/modules/storylines/queries";

const props = defineProps<{ campaignId: string; storylineId?: string | null; currentId?: string | null; busy: boolean }>();
const emit = defineEmits<{ close: []; pick: [sectionId: string] }>();

const { t } = useAppI18n();
const storylines = useCampaignQuery(() => props.campaignId, (id) => storylinesQuery(id));
const ALL = "*";
const chosen = ref<string>(props.storylineId ?? ALL);
const term = ref<string | number | null>("");

const options = computed(() => [
  { value: ALL, label: t("game-table.picker.all") },
  ...(storylines.data.value ?? []).map((storyline) => ({ value: storyline.id, label: storyline.name })),
]);
const groups = computed(() => {
  const needle = foldText(String(term.value ?? "").trim());
  return (storylines.data.value ?? [])
    .filter((storyline) => storyline.status !== "ARCHIVED" && (chosen.value === ALL || storyline.id === chosen.value))
    .flatMap((storyline) =>
      actGroupsOf(storyline).map(({ act, sections }) => ({
        key: `${storyline.id}:${act?.key ?? ""}`,
        title: [chosen.value === ALL ? storyline.name : null, act?.title].filter(Boolean).join(" · ") || storyline.name,
        sections: sections.filter((section) => section.status !== "ARCHIVED" && (!needle || foldText(section.name).includes(needle))),
      })),
    )
    .filter((group) => group.sections.length);
});
</script>

<template>
  <ModalDialog
    :model-value="true"
    :title="t('game-table.picker.title')"
    width="680px"
    :busy="busy"
    @update:model-value="emit('close')"
  >
    <div class="grid gap-4">
      <div class="grid gap-2 md:grid-cols-2">
        <TextInput
          v-model="term"
          icon="aktion-suchen"
          :placeholder="t('game-table.picker.search')"
          :aria-label="t('game-table.picker.search')"
        />
        <SelectInput
          v-model="chosen"
          :options="options"
          :aria-label="t('game-table.picker.storyline')"
        />
      </div>
      <SkeletonSwitch :loading="storylines.isPending.value">
        <template #skeleton>
          <ListSkeleton :rows="4" />
        </template>
        <EmptyState
          v-if="!groups.length"
          icon="nav-storylines"
          :text="t('game-table.picker.empty')"
          compact
        />
        <div
          v-else
          class="grid gap-4"
        >
          <section
            v-for="group in groups"
            :key="group.key"
            class="grid gap-1.5"
          >
            <h3 class="label">
              {{ group.title }}
            </h3>
            <ul class="grid gap-1.5">
              <li
                v-for="section in group.sections"
                :key="section.id"
              >
                <button
                  type="button"
                  data-track="game-table.scene.pick"
                  class="flex min-h-11 w-full items-center gap-3 rounded-control border border-line bg-parchment-card px-3 py-2 text-left hover:border-gold disabled:opacity-60"
                  :disabled="busy || section.id === currentId"
                  @click="emit('pick', section.id)"
                >
                  <Icon
                    :name="sectionLookOf(section).icon"
                    :size="20"
                    class="shrink-0 text-gold"
                  />
                  <span class="min-w-0 flex-1">
                    <span class="block font-semibold text-heading">{{ section.name }}</span>
                    <span
                      v-if="section.summary"
                      class="meta line-clamp-2"
                    >{{ section.summary }}</span>
                  </span>
                  <Badge
                    v-if="section.id === currentId"
                    tone="gold"
                  >
                    {{ t("game-table.path.now") }}
                  </Badge>
                </button>
              </li>
            </ul>
          </section>
        </div>
      </SkeletonSwitch>
    </div>
  </ModalDialog>
</template>
