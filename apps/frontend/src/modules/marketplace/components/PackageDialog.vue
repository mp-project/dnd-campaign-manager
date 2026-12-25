<script setup lang="ts">
/**
 * A package's page as a dialog over the marketplace: on top a tile per kind of content with its
 * pictures (one kind: the pictures as a slider), what it is, who made it, the viewer's campaigns
 * already holding it, the version others see with what changed, what it holds with a picture per
 * piece where it has one, and its text. „Übernehmen“ asks where to: a content
 * package into one of the viewer's campaigns they lead or edit (the import drawer of that campaign
 * opens with the check), a campaign package as a new campaign (`adoptedCampaign`, the parent opens
 * the dialog that names and builds it). „Melden“ tells the reviewers about a problem, once.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, nextTick, reactive, ref, watch } from "vue";
import { useRouter } from "vue-router";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import Icon from "@/components/base/Icon.vue";
import RadioCard from "@/components/base/RadioCard.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import TextArea from "@/components/base/TextArea.vue";
import LicenseNote from "@/components/content/LicenseNote.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import SafeHtml from "@/components/content/SafeHtml.vue";
import EmptyState from "@/components/page/EmptyState.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import PagedSlider from "@/components/page/PagedSlider.vue";
import { errorMessageKey, isApiError } from "@/core/api/errors";
import { globalKey } from "@/core/api/queryClient";
import { campaignSegment, myCampaignsQuery } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useCan } from "@/core/permissions/useCan";
import { useReducedMotion } from "@/core/motion/reducedMotion";
import { focusFirstInvalid } from "@/core/ui/focusInvalid";
import { useToast } from "@/core/ui/toast";

import { adoptAsCampaign, adoptIntoCampaign, type PackageEntry, reportMarketplacePackage, type ReportReason } from "../api";
import { useMarketplaceErrorText } from "../errors";
import { usePackageFacts } from "../facts";
import { packageDetailIn, packageLanguages, usePackageLanguage } from "../language";
import { useLibraryCopy } from "../libraryCopy";
import { contentFileIcon, packageKindIcon, REPORT_REASONS } from "../model";
import { usePartLabel } from "../parts";
import { marketplacePackageQuery } from "../queries";
import PackageCategories from "./PackageCategories.vue";
import PackageEntryDialog from "./PackageEntryDialog.vue";
import PackageGallery from "./PackageGallery.vue";
import PackageOverview from "./PackageOverview.vue";

const open = defineModel<boolean>({ required: true });
/**
 * `preferredTarget`: the campaign chosen first, when the viewer may take content into it;
 * `initialPart`: the kind of content shown open first (a shelf's area tile).
 */
const props = defineProps<{ packageId: string; preferredTarget?: string | undefined; initialPart?: string | undefined }>();
const emit = defineEmits<{ adoptedCampaign: [importId: string] }>();

// i18n-dynamic: marketplace.kinds.*, marketplace.languages.*, marketplace.report.reasons.*
const { t } = useAppI18n();
const format = useFormat();
const toast = useToast();
const router = useRouter();
const queryClient = useQueryClient();
const { canGlobally } = useCan();
const errorText = useMarketplaceErrorText();

const query = useQuery(computed(() => marketplacePackageQuery(props.packageId)));
const language = usePackageLanguage();
const entry = computed(() => (query.data.value ? packageDetailIn(query.data.value, language.value) : undefined));
/** The package's own language first, then those it is translated into. */
const languages = computed(() => (entry.value ? [entry.value.language, ...packageLanguages(entry.value)] : []));
/** The package left the marketplace (locked, withdrawn) while the dialog was open, or before. */
const gone = computed(() => isApiError(query.error.value) && query.error.value.status === 404);
const mode = ref<"detail" | "adopt" | "report">("detail");
watch(gone, (isGone) => {
  if (isGone) mode.value = "detail";
});
watch(open, (isOpen) => {
  if (isOpen) mode.value = "detail";
});

/** Campaigns the viewer leads or edits that take changes now. */
const campaigns = useQuery(myCampaignsQuery);
const targets = computed(() =>
  (campaigns.data.value?.data ?? []).filter(
    (campaign) => (campaign.role === "OWNER" || campaign.role === "EDITOR") && !campaign.readOnly && !campaign.archivedAt,
  ),
);
const target = ref("");
watch(targets, (list) => {
  if (props.preferredTarget && list.some((campaign) => campaign.id === props.preferredTarget) && !target.value) {
    target.value = props.preferredTarget;
  } else if (!list.some((campaign) => campaign.id === target.value)) {
    target.value = list.length === 1 ? (list[0]?.id ?? "") : "";
  }
}, { immediate: true });
const targetError = ref("");

/** Content of the viewer's own library goes in as a copy linked to the library (built anew when it changed there). */
const libraryCopy = useLibraryCopy();
const fromLibrary = computed(() => entry.value?.kind === "CONTENT" && entry.value.visibility === "PRIVATE");

const adopt = useMutation({
  mutationFn: async () => {
    if (entry.value?.kind === "CAMPAIGN") return { campaign: null, started: await adoptAsCampaign(props.packageId) };
    const campaign = targets.value.find((candidate) => candidate.id === target.value);
    if (!campaign) throw new Error("No target");
    return { campaign, started: await adoptIntoCampaign(campaign.id, props.packageId) };
  },
  onSuccess: ({ campaign, started }) => {
    void queryClient.invalidateQueries({ queryKey: globalKey("marketplace") });
    if (!campaign) {
      emit("adoptedCampaign", started.id);
      return;
    }
    void router.push({ name: "campaign-settings-data-import", params: { campaign: campaignSegment(campaign) }, query: { import: started.id } });
  },
  onError: (error) => {
    // A campaign package becomes an import of the account, whose open one waits on the dashboard.
    if (entry.value?.kind === "CAMPAIGN" && isApiError(error) && (error.details as { reason?: unknown } | undefined)?.reason === "importRunning") {
      toast.show(t("marketplace.errors.campaignImportRunning"), {
        tone: "danger",
        action: { label: t("marketplace.adopt.toDashboard"), run: () => router.push({ name: "dashboard" }) },
      });
      return;
    }
    toast.show(errorText(error), { tone: "danger" });
  },
});

function submitAdopt(): void {
  targetError.value = "";
  if (entry.value?.kind === "CONTENT" && !target.value) {
    targetError.value = t("marketplace.adopt.targetMissing");
    return;
  }
  const campaign = targets.value.find((candidate) => candidate.id === target.value);
  if (fromLibrary.value && campaign) {
    libraryCopy.copy.mutate({ campaign, packageId: props.packageId });
    return;
  }
  adopt.mutate();
}

const report = reactive<{ reason: ReportReason | ""; text: string }>({ reason: "", text: "" });
const reportErrors = reactive({ reason: "", text: "" });
const reportForm = ref<HTMLFormElement>();
const sendReport = useMutation({
  mutationFn: () =>
    reportMarketplacePackage(props.packageId, {
      reason: report.reason as ReportReason,
      ...(report.text.trim() ? { text: report.text.trim() } : {}),
    }),
  onSuccess: () => {
    toast.show(t("marketplace.report.sent"));
    report.reason = "";
    report.text = "";
    mode.value = "detail";
    void queryClient.invalidateQueries({ queryKey: marketplacePackageQuery(props.packageId).queryKey });
  },
  onError: (error) => toast.show(errorText(error), { tone: "danger" }),
});

function submitReport(): void {
  reportErrors.reason = report.reason ? "" : t("marketplace.report.reasonMissing");
  reportErrors.text = report.text.length > 2000 ? t("marketplace.report.textTooLong") : "";
  if (reportErrors.reason || reportErrors.text) {
    if (reportForm.value) focusFirstInvalid(reportForm.value);
    return;
  }
  sendReport.mutate();
}

const partLabel = usePartLabel();
const openPart = ref<string | null>(props.initialPart ?? null);
/** The kind whose content is listed: the one of the tile opened last or of the select, else the first. */
const listedFile = ref<string | null>(openPart.value);
watch(openPart, (file) => {
  if (file) listedFile.value = file;
});
watch(() => props.packageId, () => {
  openPart.value = null;
  listedFile.value = null;
});
const listed = computed(() => {
  const contents = entry.value?.version.contents ?? [];
  return contents.find((part) => part.file === listedFile.value) ?? contents[0];
});
/** The list lies below the tiles, on phones out of view: a kind without pictures to open scrolls to it. */
const contents = ref<HTMLElement>();
const reducedMotion = useReducedMotion();
async function showList(smooth = true): Promise<void> {
  await nextTick();
  contents.value?.scrollIntoView({ block: "start", behavior: smooth && !reducedMotion.value ? "smooth" : "auto" });
}
watch(contents, (section) => {
  const part = props.initialPart;
  if (section && part && openPart.value === part && !entry.value?.pictures.some((picture) => picture.file === part)) void showList(false);
});
const partOptions = computed(() => (entry.value?.version.contents ?? []).map((part) => ({ value: part.file, label: partLabel(part.file, part.count) })));
/** Its pieces with their preview; versions without previews only name them. */
const listedPieces = computed<{ name: string; entry: PackageEntry | null }[]>(() =>
  listed.value?.entries.length
    ? listed.value.entries.map((piece) => ({ name: piece.name, entry: piece }))
    : (listed.value?.names ?? []).map((name) => ({ name, entry: null })),
);

/** The picture of a named piece of content, matched by kind and name. */
function pictureOf(file: string, name: string): string | null {
  return entry.value?.pictures.find((picture) => picture.file === file && picture.name === name)?.url ?? null;
}

const facts = usePackageFacts();
const previewOpen = ref(false);
const preview = ref<{ entry: PackageEntry; file: string } | null>(null);

function openPreview(file: string, entry: PackageEntry): void {
  preview.value = { entry, file };
  previewOpen.value = true;
}

const mayAdopt = computed(() => (entry.value?.kind === "CAMPAIGN" ? canGlobally("marketplace.adoptCampaign") : true));
const busy = computed(() => adopt.isPending.value || libraryCopy.copy.isPending || sendReport.isPending.value);
const title = computed(() => {
  if (mode.value === "adopt") return t("marketplace.adopt.title", { name: entry.value?.title ?? "" });
  if (mode.value === "report") return t("marketplace.report.title", { name: entry.value?.title ?? "" });
  return entry.value?.title ?? t("marketplace.dialog.title");
});
</script>

<template>
  <ModalDialog
    v-model="open"
    :title="title"
    width="760px"
    :busy="busy"
  >
    <PackageEntryDialog
      v-model="previewOpen"
      :entry="preview?.entry ?? null"
      :file="preview?.file ?? ''"
      :picture="preview ? pictureOf(preview.file, preview.entry.name) : null"
    />
    <SkeletonSwitch :loading="query.isPending.value">
      <template #skeleton>
        <div class="grid gap-3">
          <Skeleton shape="heading" />
          <Skeleton
            shape="text"
            :lines="6"
          />
        </div>
      </template>
      <InfoNote
        v-if="gone"
        tone="warn"
        class="mb-4"
        announce
      >
        {{ t("marketplace.dialog.gone") }}
        <template v-if="entry">
          {{ t("marketplace.dialog.goneKept") }}
        </template>
      </InfoNote>
      <InfoNote
        v-if="query.isError.value && !gone"
        tone="danger"
      >
        {{ t(errorMessageKey(query.error.value)) }}
      </InfoNote>

      <div
        v-else-if="entry && mode === 'detail'"
        class="grid gap-5"
      >
        <PackageCategories
          v-if="entry.version.contents.length > 1"
          v-model="openPart"
          :parts="entry.version.contents"
          :pictures="entry.pictures"
          :kind="entry.kind"
          @list="showList()"
        />
        <PackageGallery
          v-else
          :pictures="entry.pictures.length ? entry.pictures : entry.cover ? [{ file: '', name: entry.title, translations: {}, ...entry.cover }] : []"
          :kind="entry.kind"
          :icon="entry.version.contents[0] ? contentFileIcon(entry.version.contents[0].file) : undefined"
          :label="t('marketplace.gallery.label', { name: entry.title })"
        />
        <div class="flex flex-wrap items-center gap-1.5">
          <Badge
            v-if="entry.official"
            tone="gold"
            icon="ui-shield"
          >
            {{ t("marketplace.official") }}
          </Badge>
          <Badge
            tone="outline"
            :icon="packageKindIcon(entry.kind)"
          >
            {{ t(`marketplace.kinds.${entry.kind}`) }}
          </Badge>
          <Badge tone="neutral">
            {{ format.list(languages.map((code) => t(`marketplace.languages.${code}`))) }}
          </Badge>
          <Badge
            v-if="entry.version.editionYear"
            tone="sand"
            icon="nav-regelwerk"
          >
            {{ t("marketplace.edition", { year: entry.version.editionYear }) }}
          </Badge>
          <Badge
            v-for="tag in entry.tags"
            :key="tag"
            tone="blue"
          >
            {{ tag }}
          </Badge>
          <Badge
            v-if="entry.adopted"
            tone="ok"
            icon="ui-check-circle"
          >
            {{ t("marketplace.dialog.adopted") }}
          </Badge>
          <Badge
            v-if="entry.visibility === 'PRIVATE'"
            tone="gold"
            icon="nav-bibliothek"
          >
            {{ t("marketplace.library.inLibrary") }}
          </Badge>
          <Badge
            v-else-if="entry.own"
            tone="gold"
          >
            {{ t("marketplace.dialog.own") }}
          </Badge>
        </div>
        <p class="text-[1.0625rem]">
          {{ entry.summary }}
        </p>
        <InfoNote
          v-if="entry.usedIn.length"
          tone="ok"
        >
          {{ t("marketplace.dialog.usedIn", { names: format.list(entry.usedIn.map((campaign) => campaign.name)) }) }}
        </InfoNote>
        <dl class="grid gap-x-6 gap-y-1 text-[0.9375rem] sm:grid-cols-2">
          <div
            v-if="entry.visibility === 'PUBLIC'"
            class="flex gap-2"
          >
            <dt class="text-ink-2">
              {{ t("marketplace.dialog.author") }}
            </dt>
            <dd>{{ entry.author.displayName }}</dd>
          </div>
          <div class="flex gap-2">
            <dt class="text-ink-2">
              {{ t("marketplace.dialog.version") }}
            </dt>
            <dd>{{ t("marketplace.dialog.versionOf", { label: entry.version.label, date: format.date(entry.version.approvedAt, "date") }) }}</dd>
          </div>
          <div
            v-if="entry.visibility === 'PUBLIC'"
            class="flex gap-2"
          >
            <dt class="text-ink-2">
              {{ t("marketplace.dialog.adoptions") }}
            </dt>
            <dd class="num">
              {{ format.number(entry.adoptionCount) }}
            </dd>
          </div>
          <div class="flex gap-2">
            <dt class="text-ink-2">
              {{ t("marketplace.dialog.size") }}
            </dt>
            <dd class="num">
              {{ format.bytes(entry.version.sizeBytes) }}
            </dd>
          </div>
        </dl>

        <PackageOverview
          v-if="entry.kind === 'CAMPAIGN' && entry.version.overview"
          :overview="entry.version.overview"
        />

        <section
          v-if="entry.version.contents.length"
          ref="contents"
          class="scroll-mt-20"
        >
          <div class="mb-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <h3 class="section-title">
              {{ t("marketplace.dialog.contents") }}
            </h3>
            <SelectInput
              v-if="listed && entry.version.contents.length > 1"
              :model-value="listed.file"
              :options="partOptions"
              :aria-label="t('marketplace.dialog.part')"
              class="w-full sm:w-72"
              @update:model-value="listedFile = $event || null"
            />
          </div>
          <template v-if="listed">
            <h4
              v-if="entry.version.contents.length === 1"
              class="mb-2 flex items-center gap-1.5 font-semibold"
            >
              <Icon
                :name="contentFileIcon(listed.file)"
                :size="16"
                class="text-brand"
              />{{ partLabel(listed.file, listed.count) }}
            </h4>
            <PagedSlider
              v-slot="{ item }"
              :key="listed.file"
              :items="listedPieces"
              :item-key="(item) => item.name"
              :label="partLabel(listed.file, listed.count)"
              :rows="4"
              :columns="2"
              :min-width="240"
            >
              <component
                :is="item.entry ? 'button' : 'div'"
                :type="item.entry ? 'button' : undefined"
                class="entry"
                :class="item.entry && 'is-open'"
                :data-track="item.entry ? 'marketplace.preview' : undefined"
                @click="item.entry && openPreview(listed.file, item.entry)"
              >
                <img
                  v-if="pictureOf(listed.file, item.name)"
                  :src="pictureOf(listed.file, item.name) ?? ''"
                  alt=""
                  class="size-12 shrink-0 rounded-[6px] border border-line object-cover"
                  loading="lazy"
                >
                <span
                  v-else
                  class="flex size-12 shrink-0 items-center justify-center rounded-[6px] bg-navy-900 text-gold-light"
                  aria-hidden="true"
                ><Icon
                  :name="contentFileIcon(listed.file)"
                  :size="22"
                /></span>
                <span class="min-w-0 leading-tight">
                  <span class="block truncate font-semibold">{{ item.name }}</span>
                  <span
                    v-if="item.entry"
                    class="block truncate text-[0.8125rem] text-ink-2"
                  >{{ facts.line(listed.file, item.entry.facts) || item.entry.summary }}</span>
                </span>
              </component>
            </PagedSlider>
            <p
              v-if="listed.count > listedPieces.length"
              class="meta mt-1.5"
            >
              {{ t("marketplace.dialog.more", { count: listed.count - listedPieces.length }) }}
            </p>
          </template>
        </section>

        <section v-if="entry.descriptionHtml">
          <h3 class="section-title mb-2">
            {{ t("marketplace.dialog.description") }}
          </h3>
          <SafeHtml :html="entry.descriptionHtml" />
        </section>

        <section>
          <h3 class="section-title mb-2">
            {{ t("marketplace.dialog.versions") }}
          </h3>
          <ol class="grid gap-2">
            <li
              v-for="version in entry.versions"
              :key="version.id"
            >
              <p class="font-semibold">
                {{ t("marketplace.dialog.versionOf", { label: version.label, date: format.date(version.approvedAt, "date") }) }}
              </p>
              <p
                v-if="version.publishedBy"
                class="meta"
              >
                {{ t("marketplace.dialog.publishedBy", { name: version.publishedBy }) }}
              </p>
              <p
                v-if="version.changelog"
                class="text-[0.9375rem] whitespace-pre-line text-ink-2"
              >
                {{ version.changelog }}
              </p>
            </li>
          </ol>
        </section>
        <LicenseNote
          v-if="entry.version.licenses?.length"
          :licenses="entry.version.licenses"
        />
      </div>

      <div
        v-else-if="entry && mode === 'adopt'"
        class="grid gap-4"
      >
        <template v-if="entry.kind === 'CAMPAIGN'">
          <p>{{ t("marketplace.adopt.campaignText") }}</p>
          <InfoNote icon="ui-info">
            {{ t("marketplace.adopt.campaignNote") }}
          </InfoNote>
        </template>
        <template v-else>
          <p>{{ t("marketplace.adopt.contentText") }}</p>
          <SkeletonSwitch :loading="campaigns.isPending.value">
            <template #skeleton>
              <Skeleton
                shape="block"
                class="h-24"
              />
            </template>
            <FormField
              v-if="targets.length"
              :label="t('marketplace.adopt.target')"
              :error="targetError"
              required
            >
              <div
                class="grid gap-2 sm:grid-cols-2"
                role="radiogroup"
              >
                <RadioCard
                  v-for="campaign in targets"
                  :key="campaign.id"
                  v-model="target"
                  :value="campaign.id"
                  name="marketplace-target"
                  icon="nav-kampagne"
                  :label="campaign.name"
                  :description="t(campaign.role === 'OWNER' ? 'marketplace.adopt.asGameMaster' : 'marketplace.adopt.asEditor')"
                />
              </div>
            </FormField>
            <EmptyState
              v-else
              compact
              icon="nav-kampagne"
              :text="t('marketplace.adopt.noTarget')"
            >
              <template #action>
                <BaseButton to="/dashboard">
                  {{ t("marketplace.adopt.toDashboard") }}
                </BaseButton>
              </template>
            </EmptyState>
          </SkeletonSwitch>
          <InfoNote icon="ui-info">
            {{ t("marketplace.adopt.contentNote") }}
          </InfoNote>
          <InfoNote
            v-if="libraryCopy.preparing"
            icon="ui-refresh"
          >
            {{ t("marketplace.libraryCopy.preparing") }}
          </InfoNote>
        </template>
      </div>

      <form
        v-else-if="entry && mode === 'report'"
        ref="reportForm"
        class="grid gap-4"
        novalidate
        @submit.prevent="submitReport"
      >
        <p>{{ t("marketplace.report.text") }}</p>
        <FormField
          :label="t('marketplace.report.reason')"
          :error="reportErrors.reason"
          required
        >
          <div
            class="grid gap-2 sm:grid-cols-2"
            role="radiogroup"
          >
            <RadioCard
              v-for="reason in REPORT_REASONS"
              :key="reason"
              v-model="report.reason"
              :value="reason"
              name="marketplace-report-reason"
              :label="t(`marketplace.report.reasons.${reason}`)"
            />
          </div>
        </FormField>
        <FormField
          v-slot="field"
          :label="t('marketplace.report.details')"
          :hint="t('marketplace.report.detailsHint')"
          :error="reportErrors.text"
        >
          <TextArea
            :id="field.id"
            v-model="report.text"
            :rows="4"
            maxlength="2000"
            :invalid="field.invalid"
            :aria-describedby="field.describedby"
          />
        </FormField>
      </form>
    </SkeletonSwitch>

    <template #footer>
      <template v-if="entry && mode === 'detail' && !gone">
        <BaseButton
          v-if="!entry.own && !entry.reported"
          variant="ghost"
          icon="ui-flag"
          data-track="marketplace.report.open"
          @click="mode = 'report'"
        >
          {{ t("marketplace.report.open") }}
        </BaseButton>
        <span
          v-else-if="entry.reported"
          class="meta inline-flex items-center gap-1.5"
        ><Icon
          name="ui-check"
          :size="16"
        />{{ t("marketplace.report.done") }}</span>
        <span v-else />
        <BaseButton
          v-if="mayAdopt"
          variant="primary"
          icon="aktion-import"
          data-track="marketplace.adopt.open"
          @click="mode = 'adopt'"
        >
          {{ t("marketplace.adopt.open") }}
        </BaseButton>
      </template>
      <template v-else-if="entry && mode === 'adopt'">
        <BaseButton
          :disabled="busy"
          @click="mode = 'detail'"
        >
          {{ t("common.actions.back") }}
        </BaseButton>
        <BaseButton
          variant="primary"
          icon="aktion-import"
          :loading="adopt.isPending.value || libraryCopy.copy.isPending"
          :disabled="entry.kind === 'CONTENT' && !targets.length"
          data-track="marketplace.adopt.start"
          @click="submitAdopt"
        >
          {{ entry.kind === "CAMPAIGN" ? t("marketplace.adopt.startCampaign") : t("marketplace.adopt.start") }}
        </BaseButton>
      </template>
      <template v-else-if="entry && mode === 'report'">
        <BaseButton
          :disabled="busy"
          @click="mode = 'detail'"
        >
          {{ t("common.actions.back") }}
        </BaseButton>
        <BaseButton
          variant="primary"
          icon="ui-flag"
          :loading="sendReport.isPending.value"
          data-track="marketplace.report.send"
          @click="submitReport"
        >
          {{ t("marketplace.report.send") }}
        </BaseButton>
      </template>
      <template v-else>
        <span />
        <BaseButton @click="open = false">
          {{ t("common.actions.close") }}
        </BaseButton>
      </template>
    </template>
  </ModalDialog>
</template>

<style scoped>
.entry {
  display: flex;
  width: 100%;
  min-width: 0;
  align-items: center;
  gap: 0.625rem;
  padding: 0.375rem 0.5rem 0.375rem 0.375rem;
  border: 1px solid var(--color-line);
  border-radius: var(--radius-control);
  background: var(--color-parchment-card);
  text-align: left;
  transition: border-color 150ms ease, background-color 150ms ease;
}

.entry.is-open { cursor: pointer; }

.entry.is-open:hover { border-color: var(--color-gold); background: var(--color-parchment-sunk); }

.entry:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
</style>
