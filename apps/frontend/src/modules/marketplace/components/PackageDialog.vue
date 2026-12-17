<script setup lang="ts">
/**
 * A package's page as a dialog over the marketplace: what it is, who made it, the version others
 * see with what changed, what it holds by kind and its text. „Übernehmen“ asks where to: a content
 * package into one of the viewer's campaigns they lead or edit (the import drawer of that campaign
 * opens with the check), a campaign package as a new campaign (`adoptedCampaign`, the parent opens
 * the dialog that names and builds it). „Melden“ tells the reviewers about a problem, once.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, reactive, ref, watch } from "vue";
import { useRouter } from "vue-router";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import Icon from "@/components/base/Icon.vue";
import RadioCard from "@/components/base/RadioCard.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import TextArea from "@/components/base/TextArea.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import SafeHtml from "@/components/content/SafeHtml.vue";
import EmptyState from "@/components/page/EmptyState.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey, isApiError } from "@/core/api/errors";
import { globalKey } from "@/core/api/queryClient";
import { campaignSegment, myCampaignsQuery } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useCan } from "@/core/permissions/useCan";
import { focusFirstInvalid } from "@/core/ui/focusInvalid";
import { useToast } from "@/core/ui/toast";
import { EXPORT_AREAS } from "@/modules/import-export/model";

import { adoptAsCampaign, adoptIntoCampaign, reportMarketplacePackage, type ReportReason } from "../api";
import { useMarketplaceErrorText } from "../errors";
import { useLibraryCopy } from "../libraryCopy";
import { packageKindIcon, REPORT_REASONS } from "../model";
import { marketplacePackageQuery } from "../queries";
import PackageCover from "./PackageCover.vue";

const open = defineModel<boolean>({ required: true });
/** `preferredTarget`: the campaign chosen first, when the viewer may take content into it. */
const props = defineProps<{ packageId: string; preferredTarget?: string | undefined }>();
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
const entry = computed(() => query.data.value);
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

const KNOWN_FILES: ReadonlySet<string> = new Set(EXPORT_AREAS.flatMap((area) => area.files));

/** A kind of content with its count ("3 Orte"); a kind this app doesn't know reads as content. */
function partLabel(file: string, count: number): string {
  // i18n-dynamic: import-export.files.*
  return KNOWN_FILES.has(file)
    ? t(`import-export.files.${file}` as never, count, { count: format.number(count) })
    : t("marketplace.dialog.otherContent", count, { count: format.number(count) });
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
        <PackageCover
          v-if="entry.cover"
          class="aspect-[16/7] w-full"
          :cover="entry.cover"
          :kind="entry.kind"
          alt=""
        />
        <div class="flex flex-wrap items-center gap-1.5">
          <Badge
            v-if="entry.official"
            tone="gold"
            icon="nav-regelwerk"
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
            {{ t(`marketplace.languages.${entry.language}`) }}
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

        <section v-if="entry.version.contents.length">
          <h3 class="section-title mb-2">
            {{ t("marketplace.dialog.contents") }}
          </h3>
          <ul class="grid gap-2">
            <li
              v-for="part in entry.version.contents"
              :key="part.file"
            >
              <p class="font-semibold">
                {{ partLabel(part.file, part.count) }}
              </p>
              <p class="text-[0.9375rem] text-ink-2">
                {{ format.list(part.names) }}<template v-if="part.count > part.names.length">
                  {{ t("marketplace.dialog.more", { count: part.count - part.names.length }) }}
                </template>
              </p>
            </li>
          </ul>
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
