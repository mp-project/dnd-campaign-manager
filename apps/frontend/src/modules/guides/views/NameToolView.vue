<script setup lang="ts">
/**
 * NPC name generator (`/werkzeuge/npc-namen`, `/en/tools/npc-names`): ten names at a time for
 * people of a species (the lists of the random character), taverns or places (lists of their own
 * per language), each copied with a click.
 */
import { DEFAULT_LOCALE, type Locale } from "@dnd/i18n";
import { computed, ref, watch } from "vue";
import { useRoute } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import IconButton from "@/components/base/IconButton.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import { useAppI18n } from "@/core/i18n";
import { useToast } from "@/core/ui/toast";
import { randomName } from "@/modules/characters/random/names";

import ToolPage from "../components/ToolPage.vue";
import { distinctNames, placeName, tavernName } from "../tools/names";

type Kind = "npc" | "tavern" | "place";

const SPECIES = ["human", "elf", "dwarf", "halfling", "gnome", "half-elf", "half-orc", "dragonborn", "tiefling", "goliath"] as const;
type Species = (typeof SPECIES)[number];
const COUNT = 10;

const { t } = useAppI18n();
const route = useRoute();
const toast = useToast();
const language = computed<Locale>(() => (route.meta.locale as Locale | undefined) ?? DEFAULT_LOCALE);

const kind = ref<Kind>("npc");
const species = ref<Species>("human");
const names = ref<string[]>([]);

const kinds = computed(() => (["npc", "tavern", "place"] as const).map((value) => ({ value, label: t(`guides.tools.names.ui.kinds.${value}`) })));
const speciesOptions = computed(() => SPECIES.map((value) => ({ value, label: t(`guides.tools.names.ui.speciesNames.${value}`) })));

function generate(): void {
  const make =
    kind.value === "npc"
      ? () => randomName(species.value, Math.random)
      : kind.value === "tavern"
        ? () => tavernName(language.value, Math.random)
        : () => placeName(language.value, Math.random);
  names.value = distinctNames(COUNT, make);
}
watch([kind, species, language], generate, { immediate: true });

function chooseSpecies(value: Species | "" | undefined): void {
  if (value) species.value = value;
}

async function copy(name: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(name);
    toast.show(t("guides.tools.names.ui.copied", { name }), { tone: "ok" });
  } catch {
    toast.show(t("guides.tools.names.ui.copyFailed"), { tone: "danger" });
  }
}
</script>

<template>
  <ToolPage
    tool="names"
    :how="['one']"
    :questions="2"
  >
    <article class="card grid gap-5 px-5 py-5 md:px-7 md:py-6">
      <div class="flex flex-wrap items-end gap-4">
        <SegmentedControl
          v-model="kind"
          data-track="tools.names.kind"
          :options="kinds"
          :label="t('guides.tools.names.ui.kind')"
        />
        <label
          v-if="kind === 'npc'"
          class="grid min-w-52 gap-1.5"
        >
          <span class="text-[0.9375rem] text-ink-2">{{ t("guides.tools.names.ui.species") }}</span>
          <SelectInput
            :model-value="species"
            data-track="tools.names.species"
            :options="speciesOptions"
            :aria-label="t('guides.tools.names.ui.species')"
            @update:model-value="chooseSpecies"
          />
        </label>
        <BaseButton
          data-track="tools.names.again"
          :data-track-detail="kind"
          variant="primary"
          icon="ui-refresh"
          @click="generate"
        >
          {{ t("guides.tools.names.ui.again") }}
        </BaseButton>
      </div>
      <ul
        class="grid gap-2 sm:grid-cols-2"
        aria-live="polite"
      >
        <li
          v-for="name in names"
          :key="name"
          class="name flex items-center justify-between gap-2 rounded-card py-1 pr-1 pl-4"
        >
          <span class="font-heading text-[1.125rem] text-heading">{{ name }}</span>
          <IconButton
            data-track="tools.names.copy"
            :data-track-detail="kind"
            icon="ui-file"
            :label="t('guides.tools.names.ui.copy', { name })"
            @click="copy(name)"
          />
        </li>
      </ul>
    </article>
  </ToolPage>
</template>

<style scoped>
.name {
  background-color: var(--color-parchment-sunk);
}
</style>
