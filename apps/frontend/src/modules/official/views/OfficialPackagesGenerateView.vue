<script setup lang="ts">
/**
 * Official packages made from official content (`/offiziell/pakete/erzeugen`, administrators), in
 * the editor drawer over the packages tab: a workbench or the official library, a kind, then the
 * content ticked off, one package per piece (titled, described and pictured like it in both
 * languages; content with a package of its own is passed over) or one package of all of it with
 * texts of its own. Monsters, items and spells suggest groups (creature type, category, spell
 * list) that tick their content and name the package. Listed at once, without review.
 */
import { useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, ref, watch } from "vue";
import { useRouter } from "vue-router";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import CheckBox from "@/components/base/CheckBox.vue";
import FormField from "@/components/base/FormField.vue";
import RadioCard from "@/components/base/RadioCard.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import TextInput from "@/components/base/TextInput.vue";
import EditorDrawer from "@/components/editor/EditorDrawer.vue";
import EmptyState from "@/components/page/EmptyState.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { cachePolicy } from "@/core/api/cachePolicy";
import { globalKey, meKey } from "@/core/api/queryClient";
import { useAppI18n } from "@/core/i18n";
import { foldText } from "@/core/search/settledTerm";
import { useSearchContentKinds } from "@/core/search/entries";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { focusFirstInvalid } from "@/core/ui/focusInvalid";
import { useToast } from "@/core/ui/toast";

import { createOfficialPackages, listOfficialCandidates } from "../api";
import { useOfficialErrorText } from "../errors";
import { GENERATION_KINDS, GROUPED_KINDS, type GenerationGroup, type GenerationKind, loadGroups } from "../generation";
import { officialLibraryQuery, officialRulesetsQuery } from "../queries";

const MAX_CONTENT = 500;

const { t } = useAppI18n();
const toast = useToast();
const router = useRouter();
const queryClient = useQueryClient();
const errorText = useOfficialErrorText();
const kinds = useSearchContentKinds();
const rules = useRuleLabels();

const rulesets = useQuery(officialRulesetsQuery);
const library = useQuery(officialLibraryQuery);
const sources = computed(() => [
  ...(rulesets.data.value?.data ?? []).flatMap((ruleset) =>
    ruleset.workbench ? [{ value: ruleset.workbench.campaignId, label: t("official.packages.generate.workbench", { name: ruleset.name }) }] : [],
  ),
  ...(library.data.value?.library ? [{ value: library.data.value.library.id, label: t("official.packages.generate.library") }] : []),
]);
const kindLabel = (kind: GenerationKind) => {
  const found = kinds.find((entry) => entry.assetType === kind && entry.facet === undefined);
  return found ? t(found.label) : kind;
};
const kindOptions = computed(() => GENERATION_KINDS.map((kind) => ({ value: kind, label: kindLabel(kind) })));

const source = ref("");
const kind = ref<GenerationKind>("MONSTER");
const mode = ref<"EACH" | "TOGETHER">("EACH");
const chosen = ref<string[]>([]);
const term = ref("");
const texts = ref({ title: "", summary: "", titleEn: "", summaryEn: "" });
const errors = ref<{ content?: string; title?: string; summary?: string; titleEn?: string; summaryEn?: string }>({});
const failure = ref("");
const busy = ref(false);
const formElement = ref<HTMLFormElement | null>(null);
const section = ref("content");
const sections = computed(() => [{ id: "content", label: t("official.packages.generate.section"), icon: "nav-marketplace" as const }]);

watch(
  sources,
  (list) => {
    if (!source.value && list[0]) source.value = list[0].value;
  },
  { immediate: true },
);
watch([source, kind], () => {
  chosen.value = [];
  term.value = "";
});

const candidates = useQuery(
  computed(() => ({
    queryKey: globalKey("official", "candidates", source.value, kind.value),
    queryFn: () => listOfficialCandidates(source.value, kind.value),
    enabled: source.value !== "",
    ...cachePolicy("list"),
  })),
);
// i18n-dynamic: items.categories.*
const groups = useQuery(
  computed(() => ({
    queryKey: globalKey("official", "groups", source.value, kind.value),
    queryFn: () =>
      loadGroups(source.value, kind.value, {
        creatureType: (code: string) => rules.creatureType(code),
        itemCategory: (code: string) => t(`items.categories.${code}` as never),
      }),
    enabled: source.value !== "" && GROUPED_KINDS.has(kind.value),
    ...cachePolicy("list"),
  })),
);

const rows = computed(() => candidates.data.value?.data ?? []);
const shown = computed(() => {
  const folded = foldText(term.value.trim());
  return folded ? rows.value.filter((row) => foldText(row.title).includes(folded)) : rows.value;
});
const packaged = (row: { packageId: string | null }) => mode.value === "EACH" && row.packageId !== null;
const selectable = computed(() => shown.value.filter((row) => !packaged(row)));
const chosenSet = computed(() => new Set(chosen.value));
const newCount = computed(() => rows.value.filter((row) => chosenSet.value.has(row.assetId) && !packaged(row)).length);

function toggle(assetId: string, on: boolean): void {
  chosen.value = on ? [...new Set([...chosen.value, assetId])] : chosen.value.filter((id) => id !== assetId);
}

function chooseShown(on: boolean): void {
  const ids = new Set(selectable.value.map((row) => row.assetId));
  chosen.value = on ? [...new Set([...chosen.value, ...ids])] : chosen.value.filter((id) => !ids.has(id));
}

function chooseGroup(group: GenerationGroup): void {
  const known = new Set(rows.value.map((row) => row.assetId));
  chosen.value = group.assetIds.filter((id) => known.has(id));
  mode.value = "TOGETHER";
  texts.value = { ...texts.value, title: t("official.packages.generate.groupTitle", { kind: kindLabel(kind.value), group: group.label }) };
}

const saveLabel = computed(() =>
  mode.value === "EACH" ? t("official.packages.generate.createEach", newCount.value, { count: newCount.value }) : t("official.packages.generate.createTogether"),
);
const unsaved = computed(() => chosen.value.length > 0);

function check(): boolean {
  const required = t("official.packages.generate.required");
  const tooLong = t("official.packages.generate.tooLong");
  const english = texts.value.titleEn.trim() !== "" || texts.value.summaryEn.trim() !== "";
  const field = (value: string, max: number, needed: boolean) => (needed && !value.trim() ? required : value.trim().length > max ? tooLong : undefined);
  const content =
    newCount.value === 0
      ? t("official.packages.generate.contentRequired")
      : chosen.value.length > MAX_CONTENT
        ? t("official.packages.generate.tooMany", { max: MAX_CONTENT })
        : undefined;
  const together = mode.value === "TOGETHER";

  errors.value = Object.fromEntries(
    Object.entries({
      content,
      title: together ? field(texts.value.title, 120, true) : undefined,
      summary: together ? field(texts.value.summary, 200, true) : undefined,
      titleEn: together ? field(texts.value.titleEn, 120, english) : undefined,
      summaryEn: together ? field(texts.value.summaryEn, 200, english) : undefined,
    }).filter(([, value]) => value !== undefined),
  );
  return Object.keys(errors.value).length === 0;
}

async function save(): Promise<void> {
  failure.value = "";
  if (!check()) {
    void focusFirstInvalid(formElement.value);
    return;
  }
  const english = texts.value.titleEn.trim() !== "";
  busy.value = true;
  try {
    const answer = await createOfficialPackages({
      campaignId: source.value,
      assetIds: rows.value.filter((row) => chosenSet.value.has(row.assetId) && !packaged(row)).map((row) => row.assetId),
      together:
        mode.value === "TOGETHER"
          ? {
              title: texts.value.title.trim(),
              summary: texts.value.summary.trim(),
              description: "",
              language: "de",
              translations: english ? { en: { title: texts.value.titleEn.trim(), summary: texts.value.summaryEn.trim(), description: "" } } : {},
            }
          : null,
    });
    chosen.value = [];
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: meKey("marketplace") }),
      queryClient.invalidateQueries({ queryKey: globalKey("marketplace") }),
      queryClient.invalidateQueries({ queryKey: globalKey("official", "candidates") }),
    ]);
    toast.show(
      answer.skipped.length > 0
        ? t("official.packages.generate.createdSkipped", { created: answer.created.length, skipped: answer.skipped.length })
        : t("official.packages.generate.created", answer.created.length, { count: answer.created.length }),
    );
    await router.push({ name: "official-packages" });
  } catch (error) {
    failure.value = errorText(error);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <EditorDrawer
    v-model="section"
    :title="t('official.packages.generate.title')"
    :sections="sections"
    icon="nav-marketplace"
    :save-label="saveLabel"
    :close-to="{ name: 'official-packages' }"
    :busy="busy"
    :unsaved="unsaved"
    @save="save"
  >
    <form
      ref="formElement"
      class="grid gap-5"
      novalidate
      @submit.prevent="save"
    >
      <InfoNote
        v-if="failure"
        tone="danger"
        announce
      >
        {{ failure }}
      </InfoNote>
      <InfoNote>{{ t("official.packages.generate.note") }}</InfoNote>
      <div class="grid gap-4 @md:grid-cols-2">
        <FormField
          v-slot="f"
          :label="t('official.packages.generate.source')"
        >
          <SelectInput
            :id="f.id"
            v-model="source"
            :options="sources"
            :aria-describedby="f.describedby"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('official.packages.generate.kind')"
        >
          <SelectInput
            :id="f.id"
            v-model="kind"
            :options="kindOptions"
            :aria-describedby="f.describedby"
          />
        </FormField>
      </div>

      <div
        role="radiogroup"
        :aria-label="t('official.packages.generate.mode')"
        class="grid gap-3 @md:grid-cols-2"
      >
        <RadioCard
          v-model="mode"
          value="EACH"
          name="generate-mode"
          :label="t('official.packages.generate.each')"
          :description="t('official.packages.generate.eachHint')"
        />
        <RadioCard
          v-model="mode"
          value="TOGETHER"
          name="generate-mode"
          :label="t('official.packages.generate.together')"
          :description="t('official.packages.generate.togetherHint')"
        />
      </div>

      <section
        v-if="GROUPED_KINDS.has(kind)"
        class="grid gap-2"
      >
        <h3 class="text-sm font-semibold text-ink-2">
          {{ t("official.packages.generate.groups") }}
        </h3>
        <SkeletonSwitch :loading="groups.isPending.value">
          <template #skeleton>
            <div class="flex flex-wrap gap-2">
              <Skeleton
                v-for="index in 6"
                :key="index"
                shape="chip"
              />
            </div>
          </template>
          <div
            v-if="groups.data.value?.length"
            class="flex flex-wrap gap-2"
          >
            <BaseButton
              v-for="group in groups.data.value"
              :key="group.key"
              size="sm"
              data-track="official.package.group"
              @click="chooseGroup(group)"
            >
              {{ t("official.packages.generate.groupChip", { name: group.label, count: group.assetIds.length }) }}
            </BaseButton>
          </div>
          <p
            v-else
            class="text-sm text-ink-3"
          >
            {{ t("official.packages.generate.noGroups") }}
          </p>
        </SkeletonSwitch>
      </section>

      <template v-if="mode === 'TOGETHER'">
        <div class="grid gap-4 @md:grid-cols-2">
          <FormField
            v-slot="f"
            name="title"
            :label="t('official.packages.generate.packageTitle')"
            :error="errors.title"
            required
          >
            <TextInput
              :id="f.id"
              v-model="texts.title"
              :aria-describedby="f.describedby"
              :aria-required="f.required"
              :invalid="!!errors.title"
              :maxlength="120"
            />
          </FormField>
          <FormField
            v-slot="f"
            :label="t('official.packages.generate.packageTitleEn')"
            :hint="t('official.packages.generate.englishHint')"
            :error="errors.titleEn"
          >
            <TextInput
              :id="f.id"
              v-model="texts.titleEn"
              :aria-describedby="f.describedby"
              :invalid="!!errors.titleEn"
              :maxlength="120"
            />
          </FormField>
          <FormField
            v-slot="f"
            :label="t('official.packages.generate.packageSummary')"
            :error="errors.summary"
            required
          >
            <TextInput
              :id="f.id"
              v-model="texts.summary"
              :aria-describedby="f.describedby"
              :aria-required="f.required"
              :invalid="!!errors.summary"
              :maxlength="200"
            />
          </FormField>
          <FormField
            v-slot="f"
            :label="t('official.packages.generate.packageSummaryEn')"
            :error="errors.summaryEn"
          >
            <TextInput
              :id="f.id"
              v-model="texts.summaryEn"
              :aria-describedby="f.describedby"
              :invalid="!!errors.summaryEn"
              :maxlength="200"
            />
          </FormField>
        </div>
      </template>

      <FormField
        v-slot="f"
        :label="t('official.packages.generate.content', { count: newCount })"
        :error="errors.content"
      >
        <div class="grid gap-3">
          <div class="flex flex-wrap items-center gap-2">
            <TextInput
              :id="f.id"
              v-model="term"
              type="search"
              class="min-w-48 flex-1"
              :placeholder="t('official.packages.generate.search')"
              :aria-describedby="f.describedby"
            />
            <BaseButton
              size="sm"
              :disabled="selectable.length === 0"
              @click="chooseShown(true)"
            >
              {{ t("official.packages.generate.chooseShown") }}
            </BaseButton>
            <BaseButton
              size="sm"
              :disabled="chosen.length === 0"
              @click="chooseShown(false)"
            >
              {{ t("official.packages.generate.clearShown") }}
            </BaseButton>
          </div>
          <SkeletonSwitch :loading="candidates.isPending.value && source !== ''">
            <template #skeleton>
              <div class="grid gap-2">
                <Skeleton
                  v-for="index in 6"
                  :key="index"
                  shape="text"
                />
              </div>
            </template>
            <ul
              v-if="shown.length"
              class="grid max-h-[28rem] gap-1 overflow-y-auto rounded-card border border-line p-2"
              :aria-label="t('official.packages.generate.list')"
            >
              <li
                v-for="row in shown"
                :key="row.assetId"
                class="flex items-start justify-between gap-3"
              >
                <CheckBox
                  :model-value="chosenSet.has(row.assetId) && !packaged(row)"
                  :label="row.title"
                  :description="row.summary ?? undefined"
                  :disabled="packaged(row)"
                  @update:model-value="(on: boolean) => toggle(row.assetId, on)"
                />
                <Badge
                  v-if="row.packageId"
                  tone="neutral"
                  class="shrink-0"
                >
                  {{ t("official.packages.generate.hasPackage") }}
                </Badge>
              </li>
            </ul>
            <EmptyState
              v-else
              compact
              icon="nav-marketplace"
              :text="t('official.packages.generate.empty')"
            />
          </SkeletonSwitch>
        </div>
      </FormField>
    </form>
  </EditorDrawer>
</template>
