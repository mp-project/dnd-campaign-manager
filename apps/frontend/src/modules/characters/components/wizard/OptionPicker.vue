<script setup lang="ts">
/**
 * Species, class or background of a new character: cards with picture and short text, searchable.
 * Once chosen, only the choice stays, with its key values, what it brings (`features`) and its
 * description a click away; the default slot holds what belongs to it. "Choose another" brings the
 * cards back.
 */
import { computed, nextTick, ref, watch } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import type { IconName } from "@/components/base/iconNames";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import TextInput from "@/components/base/TextInput.vue";
import ReferenceName from "@/components/content/ReferenceName.vue";
import EmptyState from "@/components/page/EmptyState.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { useErrorText } from "@/core/api/errorText";
import { useContentReferences } from "@/core/content/references";
import { useAppI18n } from "@/core/i18n";
import { foldText } from "@/core/search/settledTerm";
import ContentPicture from "@/modules/media/components/ContentPicture.vue";

import type { BuildOptions } from "../../wizardOptions";

const props = defineProps<{
  campaignId: string;
  /** The kind in one word ("Klasse"), for labels. */
  label: string;
  icon: IconName;
  offered: BuildOptions;
  /** The assets of the features the choice brings, as the server computed them. */
  features: readonly string[];
}>();
const model = defineModel<string | null>({ required: true });
defineSlots<{ default?(): unknown }>();

/** More entries than this are easier found by typing. */
const SEARCH_FROM = 7;

const { t } = useAppI18n();
const errorText = useErrorText();
const choosing = ref(!model.value);
watch(model, (value) => (choosing.value = !value));
const term = ref("");
const shown = computed(() => {
  const wanted = foldText(term.value.trim());
  return props.offered.options.value.filter((option) => !wanted || foldText(`${option.name} ${option.summary ?? ""}`).includes(wanted));
});
const chosen = computed(() => props.offered.options.value.find((option) => option.assetId === model.value) ?? null);
const references = useContentReferences(
  () => props.campaignId,
  () => [model.value, ...props.features],
);

const root = ref<HTMLElement>();
async function choose(assetId: string): Promise<void> {
  model.value = assetId;
  choosing.value = false;
  term.value = "";
  await nextTick();
  root.value?.querySelector<HTMLElement>("[data-chosen]")?.focus({ preventScroll: true });
  root.value?.closest("main")?.scrollTo({ top: 0 });
}
async function chooseAnother(): Promise<void> {
  choosing.value = true;
  await nextTick();
  root.value?.querySelector<HTMLElement>("[aria-pressed=true]")?.focus();
}
</script>

<template>
  <div
    ref="root"
    class="flex flex-col gap-4"
  >
    <template v-if="choosing || !model">
      <div class="flex flex-wrap items-center gap-3">
        <TextInput
          v-if="offered.options.value.length >= SEARCH_FROM"
          v-model="term"
          type="search"
          class="min-w-0 flex-1"
          :aria-label="t('characters.guide.search', { kind: label })"
          :placeholder="t('characters.guide.search', { kind: label })"
        />
        <BaseButton
          v-if="model"
          @click="choosing = false"
        >
          {{ t("characters.guide.keep") }}
        </BaseButton>
      </div>
      <InfoNote
        v-if="offered.error.value"
        tone="danger"
      >
        {{ errorText(offered.error.value) }}
      </InfoNote>
      <SkeletonSwitch
        v-else
        :loading="offered.loading.value"
      >
        <template #skeleton>
          <div class="grid gap-2.5 @xl:grid-cols-2">
            <Skeleton
              v-for="index in 6"
              :key="index"
              shape="block"
              height="5.5rem"
            />
          </div>
        </template>
        <EmptyState
          v-if="!shown.length"
          compact
          :icon="icon"
          :text="term ? t('common.states.noResults') : t('characters.guide.nothingOffered')"
        />
        <ul
          v-else
          class="grid gap-2.5 @xl:grid-cols-2"
        >
          <li
            v-for="option in shown"
            :key="option.assetId"
            class="flex"
          >
            <button
              type="button"
              class="flex w-full items-start gap-3 rounded-card border p-2.5 text-left transition-[background-color,border-color,box-shadow] hover:border-gold hover:shadow-soft"
              :class="option.assetId === model ? 'border-primary bg-primary-soft/60' : 'border-line bg-parchment-card'"
              :aria-pressed="option.assetId === model"
              @click="choose(option.assetId)"
            >
              <ContentPicture
                :campaign-id="campaignId"
                :cover="offered.coverOf(option.assetId)"
                :size="64"
                :icon="icon"
                :icon-size="28"
              />
              <span class="flex min-w-0 flex-col gap-1">
                <span class="name-link text-[1.0625rem] leading-tight">{{ option.name }}</span>
                <span
                  v-if="option.summary"
                  class="line-clamp-2 text-[0.875rem] leading-snug text-ink-2"
                >{{ option.summary }}</span>
                <span
                  v-if="option.facts.length"
                  class="meta"
                >{{ option.facts.join(" · ") }}</span>
              </span>
            </button>
          </li>
        </ul>
      </SkeletonSwitch>
    </template>

    <template v-else>
      <section
        data-chosen
        tabindex="-1"
        class="card flex flex-col gap-3 p-4 outline-none"
        :aria-label="chosen?.name ?? references.nameOf(model)"
      >
        <div class="flex items-start gap-4">
          <ContentPicture
            :campaign-id="campaignId"
            :cover="offered.coverOf(model)"
            variant="display"
            class="size-20 @xl:size-28"
            :icon="icon"
            :icon-size="48"
          />
          <div class="flex min-w-0 flex-1 flex-col gap-1.5">
            <h3 class="font-heading text-[1.375rem] leading-tight font-bold text-heading">
              {{ chosen?.name ?? references.nameOf(model) }}
            </h3>
            <p
              v-if="chosen?.summary"
              class="text-ink-2"
            >
              {{ chosen.summary }}
            </p>
            <p
              v-if="chosen?.facts.length"
              class="meta"
            >
              {{ chosen.facts.join(" · ") }}
            </p>
            <div class="mt-1 flex flex-wrap gap-2">
              <BaseButton
                size="sm"
                icon="ui-refresh"
                @click="chooseAnother"
              >
                {{ t("characters.guide.another") }}
              </BaseButton>
              <BaseButton
                v-if="references.openerOf(model)"
                size="sm"
                variant="ghost"
                icon="nav-regelwerk"
                @click="references.openerOf(model)?.()"
              >
                {{ t("characters.guide.read") }}
              </BaseButton>
            </div>
          </div>
        </div>
        <div
          v-if="features.length"
          class="border-t border-line pt-3"
        >
          <p class="mb-1 text-[0.875rem] font-semibold">
            {{ t("characters.guide.brings") }}
          </p>
          <ul class="flex flex-wrap gap-x-4 gap-y-1 text-[0.9375rem]">
            <li
              v-for="feature in features"
              :key="feature"
            >
              <ReferenceName
                :name="references.nameOf(feature)"
                :open="references.openerOf(feature)"
              />
            </li>
          </ul>
        </div>
      </section>
      <slot />
    </template>
  </div>
</template>
