<script setup lang="ts">
/**
 * Spiel › Regelwerk (`/k/<campaign>/regelwerk` for game master and editors, `…/spiel/regelwerk` for
 * players): the rules of the campaign's edition by chapter, short and in our own words, the
 * conditions with what they do and the campaign's table rules as the last chapter. A search finds
 * sections and conditions across every chapter. The address names the chapter (`?kapitel=`) and
 * the section to scroll to (`?abschnitt=`), so the search palette can lead straight there.
 */
import { computed, nextTick, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import Icon from "@/components/base/Icon.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import TextInput from "@/components/base/TextInput.vue";
import LicenseNote from "@/components/content/LicenseNote.vue";
import FormSkeleton from "@/components/page/FormSkeleton.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import PageHeader from "@/components/page/PageHeader.vue";
import { errorMessageKey } from "@/core/api/errors";
import { campaignHomePath, useCurrentCampaign, useRuleset } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { srdLicenseOf } from "@/core/content/license";
import { useAppI18n } from "@/core/i18n";
import { useReducedMotion } from "@/core/motion/reducedMotion";
import { useCan } from "@/core/permissions/useCan";
import TableRulesDisplay from "@/modules/campaign-settings/components/TableRulesDisplay.vue";
import { settingsQuery } from "@/modules/campaign-settings/queries";

import MarkedText from "../components/MarkedText";
import RuleText from "../components/RuleText.vue";
import { anchorOf, type Chapter, chapterOfSlug, CHAPTERS, matches } from "../rulebook";
import { type RuleEntry, useRulebook } from "../useRulebook";

const { t } = useAppI18n();
const route = useRoute();
const router = useRouter();
const reduced = useReducedMotion();
const { can } = useCan();
const { campaign, campaignId, segment } = useCurrentCampaign();
const ruleset = useRuleset(() => campaign.value?.rulesetId);
const rulebook = useRulebook();
const srd = computed(() => srdLicenseOf(ruleset.data.value?.editionYear));

const chapter = computed<Chapter>(() => chapterOfSlug(route.query.kapitel) ?? CHAPTERS[0]!);
const entries = computed(() => rulebook.entriesOf(chapter.value));
const tableRules = computed(() => chapter.value.id === "tableRules");
const settings = useCampaignQuery(campaignId, settingsQuery, () => tableRules.value);

const term = ref("");
const searching = computed(() => term.value.trim().length >= 2);
const hits = computed<RuleEntry[]>(() =>
  searching.value ? rulebook.entries.value.filter((entry) => matches(`${entry.title} ${entry.text}`, term.value)) : [],
);

function open(target: Chapter, entry?: RuleEntry): void {
  term.value = "";
  void router.replace({ query: { kapitel: target.slug, ...(entry ? { abschnitt: entry.id } : {}) } });
}

/** Brings the section the address names into view once its chapter shows. */
watch(
  () => [route.query.abschnitt, chapter.value.id] as const,
  async ([section]) => {
    if (typeof section !== "string") return;
    await nextTick();
    document.getElementById(anchorOf(section))?.scrollIntoView({ behavior: reduced.value ? "auto" : "smooth", block: "start" });
  },
  { immediate: true },
);

const chapterOptions = computed(() => CHAPTERS.map((item) => ({ value: item.slug, label: rulebook.chapterTitle(item) })));
const chosenSlug = computed({
  get: () => chapter.value.slug,
  set: (slug: string) => open(chapterOfSlug(slug) ?? CHAPTERS[0]!),
});

const subtitle = computed(() =>
  ruleset.data.value ? t("ruleset.subtitle", { edition: ruleset.data.value.name }) : t("ruleset.subtitleNoEdition"),
);
const breadcrumb = computed(() => [
  { label: campaign.value?.name ?? "", to: campaign.value ? campaignHomePath(campaign.value) : "/dashboard" },
  { label: t("ruleset.title") },
]);
const settingsRoute = computed(() => ({ name: "campaign-settings-table-rules", params: { campaign: segment.value ?? "" } }));
</script>

<template>
  <PageHeader
    :title="t('ruleset.title')"
    icon="nav-regelwerk"
    :subtitle="subtitle"
    :breadcrumb="breadcrumb"
  >
    <template
      v-if="rulebook.edition.value"
      #title-extra
    >
      <Badge
        tone="gold"
        icon="orig-wuerfel"
        class="hidden md:inline-flex"
      >
        {{ rulebook.edition.value }}
      </Badge>
    </template>
  </PageHeader>

  <label class="mb-5 block md:max-w-2xl">
    <span class="sr-only">{{ t("ruleset.search.label") }}</span>
    <TextInput
      v-model="term"
      type="search"
      icon="aktion-suchen"
      :placeholder="t('ruleset.search.placeholder')"
    />
  </label>

  <div class="grid gap-5 md:grid-cols-[15rem_minmax(0,1fr)]">
    <nav
      :aria-label="t('ruleset.chaptersNav')"
      class="hidden md:block"
    >
      <ul class="sticky top-2 flex flex-col gap-1">
        <li
          v-for="item in CHAPTERS"
          :key="item.id"
        >
          <button
            type="button"
            class="flex min-h-11 w-full items-center gap-3 rounded-control px-3 text-left"
            :class="chapter.id === item.id && !searching ? 'bg-primary text-parchment-card' : 'hover:bg-parchment-sunk'"
            :aria-current="chapter.id === item.id && !searching ? 'page' : undefined"
            @click="open(item)"
          >
            <Icon
              :name="item.icon"
              :size="20"
            />
            {{ rulebook.chapterTitle(item) }}
          </button>
        </li>
      </ul>
    </nav>
    <FormField
      v-slot="f"
      :label="t('ruleset.chapter')"
      class="md:hidden"
    >
      <SelectInput
        :id="f.id"
        v-model="chosenSlug"
        :options="chapterOptions"
      />
    </FormField>

    <article class="card min-w-0 p-4 md:p-6">
      <template v-if="searching">
        <h2 class="mb-1 font-heading text-[1.25rem] font-bold text-heading">
          {{ t("ruleset.search.title") }}
        </h2>
        <p
          class="mb-4 text-[0.875rem] text-ink-2"
          aria-live="polite"
        >
          {{ hits.length ? t("ruleset.search.hits", hits.length, { count: hits.length, term: term.trim() }) : t("ruleset.search.none") }}
        </p>
        <ul class="flex flex-col gap-3">
          <li
            v-for="hit in hits"
            :key="hit.id"
          >
            <button
              type="button"
              class="w-full rounded-control border border-line bg-parchment p-3 text-left hover:border-gold"
              @click="open(hit.chapter, hit)"
            >
              <span class="flex items-center gap-1.5 text-[0.8125rem] text-ink-2">
                <Icon
                  :name="hit.chapter.icon"
                  :size="16"
                />{{ rulebook.chapterTitle(hit.chapter) }}
              </span>
              <span class="mt-0.5 block font-heading font-bold text-brand">
                <MarkedText
                  :text="hit.title"
                  :term="term"
                />
              </span>
              <span class="mt-1 line-clamp-2 text-[0.9375rem]">
                <MarkedText
                  :text="hit.text.replace(/\n+/g, ' ').replace(/(^|\s)- /g, '$1')"
                  :term="term"
                />
              </span>
            </button>
          </li>
        </ul>
      </template>

      <template v-else>
        <h2 class="mb-4 flex items-center gap-2.5 font-heading text-[1.375rem] font-bold text-heading">
          <Icon
            :name="chapter.icon"
            :size="24"
            class="text-brand"
          />
          {{ rulebook.chapterTitle(chapter) }}
        </h2>

        <template v-if="tableRules">
          <SkeletonSwitch
            v-if="settings.isPending.value"
            loading
          >
            <template #skeleton>
              <FormSkeleton
                no-footer
                textarea
                :fields="3"
              />
            </template>
          </SkeletonSwitch>
          <InfoNote
            v-else-if="settings.isError.value"
            tone="danger"
          >
            {{ t(errorMessageKey(settings.error.value)) }}
          </InfoNote>
          <TableRulesDisplay
            v-else-if="settings.data.value"
            :rules="settings.data.value.tableRules"
          />
          <div
            v-if="can('campaignSettings.update')"
            class="mt-4"
          >
            <BaseButton
              size="sm"
              icon="aktion-bearbeiten"
              :to="settingsRoute"
            >
              {{ t("ruleset.tableRules.edit") }}
            </BaseButton>
          </div>
        </template>

        <template v-else>
          <p
            v-if="chapter.id === 'conditions'"
            class="mb-5"
          >
            {{ t("ruleset.conditionsIntro") }}
          </p>
          <div class="grid gap-6">
            <section
              v-for="entry in entries"
              :id="anchorOf(entry.id)"
              :key="entry.id"
              class="scroll-mt-4"
              :aria-labelledby="`${anchorOf(entry.id)}-title`"
            >
              <h3
                :id="`${anchorOf(entry.id)}-title`"
                class="mb-1.5 border-b border-gold-soft pb-1 font-heading text-[1.0625rem] font-bold text-brand"
              >
                {{ entry.title }}
              </h3>
              <RuleText :text="entry.text" />
            </section>
          </div>
          <p class="mt-6 text-[0.8125rem] text-ink-3">
            {{ t("ruleset.summaryNote") }}
          </p>
          <LicenseNote
            v-if="srd"
            class="mt-3"
            :licenses="[{ code: srd, attribution: null }]"
          />
        </template>
      </template>
    </article>
  </div>
</template>
