<script setup lang="ts">
/**
 * Publishing (`/bibliothek/veroeffentlichen`): an editor drawer in three steps, Inhalte,
 * Details, Prüfen, that submits a version for review. The same drawer saves into the library
 * (`/bibliothek/speichern`, route `library-save`): a private package without review, page text,
 * language, tags or cover. Query: `paket` a new version of an own package (starting from its
 * newest version), `aus` a new package published from an entry of the library, `kampagne` and
 * `art` (`inhalt`, comma separated asset ids) preset by the campaign's own entries (list menus,
 * settings › Daten), `zurueck` where closing leads (else the library).
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import StepIndicator from "@/components/content/StepIndicator.vue";
import EditorDrawer from "@/components/editor/EditorDrawer.vue";
import FormSkeleton from "@/components/page/FormSkeleton.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { isApiError } from "@/core/api/errors";
import { globalKey, meKey } from "@/core/api/queryClient";
import { campaignQuery } from "@/core/campaign/campaign";
import { safeRedirectPath } from "@/core/auth/redirect";
import { useAppI18n } from "@/core/i18n";
import { focusFirstInvalid } from "@/core/ui/focusInvalid";
import { useToast } from "@/core/ui/toast";

import { type OwnPackage, type PackageKind, type PackageLanguage, submitPackage } from "../api";
import PublishedBeforeNote from "../components/PublishedBeforeNote.vue";
import PublishContentsStep from "../components/PublishContentsStep.vue";
import PublishDetailsStep from "../components/PublishDetailsStep.vue";
import PublishReviewStep from "../components/PublishReviewStep.vue";
import { usePublishErrorText } from "../errors";
import { PACKAGE_LANGUAGES } from "../model";
import {
  blankForm,
  bodyOf,
  checkStep,
  formAsNewVersion,
  formForNewVersion,
  formFromLibrary,
  publishedBefore,
  PUBLISH_STEPS,
  type PublishErrors,
  type PublishStep,
  textsOfCampaign,
} from "../publishing";
import { ownPackagesQuery } from "../queries";

// i18n-dynamic: marketplace.publish.problems.*, marketplace.publish.steps.*
const { t, locale } = useAppI18n();
const route = useRoute();
const router = useRouter();
const toast = useToast();
const queryClient = useQueryClient();
const errorText = usePublishErrorText();

const library = route.name === "library-save";
const home = "library";
/** The package a new one became a version of, as `PublishedBeforeNote` suggested. */
const versionOf = ref<string | null>(null);
const packageId = computed(() => versionOf.value ?? (typeof route.query.paket === "string" ? route.query.paket : null));
const fromLibrary = computed(() => (!library && typeof route.query.aus === "string" ? route.query.aus : null));
const newVersion = computed(() => packageId.value !== null);
const closeTo = computed(() => (typeof route.query.zurueck === "string" ? safeRedirectPath(route.query.zurueck) : { name: home }));

const own = useQuery(ownPackagesQuery);
const basisId = computed(() => packageId.value ?? fromLibrary.value);
const basis = computed(() => (basisId.value ? own.data.value?.data.find((entry) => entry.id === basisId.value) : undefined));

const language = (PACKAGE_LANGUAGES as readonly string[]).includes(locale.value) ? (locale.value as PackageLanguage) : "de";
const form = ref(blankForm(language));
const sourceCampaign = useQuery(computed(() => ({ ...campaignQuery(form.value.campaignId), enabled: !!form.value.campaignId })));
/** Published from a workbench, an official campaign or the official library: official, listed at once without review. */
const official = computed(() => {
  const source = sourceCampaign.data.value;
  return !library && !!source && (source.kind === "WORKBENCH" || source.kind === "OFFICIAL" || (source.kind === "LIBRARY" && !source.isOwner));
});
const started = ref(false);
const initial = ref("");

function start(): void {
  if (started.value) return;
  if (basisId.value) {
    if (!basis.value) return;
    form.value = packageId.value ? formForNewVersion(basis.value) : formFromLibrary(basis.value);
  } else {
    const kind = route.query.art === "CAMPAIGN" ? "CAMPAIGN" : "CONTENT";
    form.value = {
      ...blankForm(language),
      campaignId: typeof route.query.kampagne === "string" ? route.query.kampagne : "",
      kind: kind as PackageKind,
      assetIds: typeof route.query.inhalt === "string" ? route.query.inhalt.split(",").filter(Boolean) : [],
    };
  }
  initial.value = JSON.stringify(form.value);
  started.value = true;
}
watch(basis, start, { immediate: true });

const step = ref<PublishStep>("contents");
const steps = computed(() => PUBLISH_STEPS.map((id) => ({ id, label: t(`marketplace.publish.steps.${id}`) })));
const errors = reactive<PublishErrors>({});
const refused = ref<string[]>([]);
const body = ref<HTMLElement>();
const sent = ref(false);
const unsaved = computed(() => started.value && !sent.value && JSON.stringify(form.value) !== initial.value);

/** What the campaign filled in; a text the author changed is no longer replaced. */
let filledIn = { title: "", summary: "" };
watch(
  () => sourceCampaign.data.value,
  (campaign) => {
    if (!campaign || basisId.value) return;
    const untouched = !unsaved.value;
    const texts = textsOfCampaign(campaign);

    if (form.value.title === filledIn.title) form.value.title = texts.title;
    if (form.value.summary === filledIn.summary) form.value.summary = texts.summary;
    filledIn = texts;
    if (untouched) initial.value = JSON.stringify(form.value);
  },
  { immediate: true },
);

const before = computed(() => (newVersion.value ? [] : publishedBefore(own.data.value?.data ?? [], form.value, library)));

function continueAsVersion(entry: OwnPackage): void {
  form.value = formAsNewVersion(entry, form.value, filledIn);
  versionOf.value = entry.id;
  clearErrors();
}

function clearErrors(): void {
  for (const key of Object.keys(errors)) delete errors[key as keyof PublishErrors];
}

function check(at: PublishStep): boolean {
  clearErrors();
  const problems = checkStep(at, form.value, newVersion.value, library);

  for (const [field, problem] of Object.entries(problems)) errors[field as keyof PublishErrors] = t(`marketplace.publish.problems.${problem}`);
  if (Object.keys(problems).length === 0) return true;
  if (at === "review") {
    const elsewhere = Object.keys(problems).filter((field) => field !== "rightsConfirmed");
    step.value = problems.campaignId || problems.assetIds ? "contents" : elsewhere.length ? "details" : "review";
  }
  if (body.value) {
    const container = body.value;
    requestAnimationFrame(() => focusFirstInvalid(container));
  }
  return false;
}

function next(): void {
  if (!check(step.value)) return;
  step.value = step.value === "contents" ? "details" : "review";
}

function back(): void {
  clearErrors();
  step.value = step.value === "review" ? "details" : "contents";
}

const failure = ref("");
const submit = useMutation({
  mutationFn: () => submitPackage(form.value.campaignId, bodyOf(form.value, packageId.value, library)),
  onSuccess: (created) => {
    sent.value = true;
    void queryClient.invalidateQueries({ queryKey: meKey("marketplace") });
    void queryClient.invalidateQueries({ queryKey: globalKey("marketplace") });
    const name = { name: created.title };

    toast.show(
      library
        ? newVersion.value
          ? t("marketplace.library.savedVersion", name)
          : t("marketplace.library.saved", name)
        : official.value
          ? t("marketplace.publish.sentOfficial", name)
          : newVersion.value
            ? t("marketplace.publish.sentVersion", name)
            : t("marketplace.publish.sent", name),
    );
    void router.push({ name: home });
  },
  onError: (error) => {
    const reason = isApiError(error) ? (error.details as { reason?: unknown; assetIds?: unknown } | undefined) : undefined;

    if (reason?.reason === "labelTaken") {
      errors.label = errorText(error);
      step.value = "details";
    } else if (reason?.reason === "coverUnavailable") {
      errors.cover = errorText(error);
      step.value = "details";
    } else if (reason?.reason === "licenseRequired") {
      errors.license = errorText(error);
      step.value = "details";
    } else if (reason?.reason === "rightsUnconfirmed") {
      errors.rightsConfirmed = errorText(error);
      step.value = "review";
    } else if (reason?.reason === "contentUnavailable") {
      refused.value = Array.isArray(reason.assetIds) ? reason.assetIds.filter((id): id is string => typeof id === "string") : [];
      errors.assetIds = errorText(error);
      step.value = "contents";
    } else {
      failure.value = errorText(error);
    }
  },
});

function send(): void {
  failure.value = "";
  if (check("review")) submit.mutate();
}

const loading = computed(() => basisId.value !== null && own.isPending.value);
const missing = computed(() => basisId.value !== null && !own.isPending.value && !basis.value);
const title = computed(() =>
  library
    ? newVersion.value
      ? t("marketplace.library.versionTitle", { name: basis.value?.title ?? "" })
      : t("marketplace.library.drawerTitle")
    : newVersion.value
      ? t("marketplace.publish.versionTitle", { name: basis.value?.title ?? "" })
      : t("marketplace.publish.drawerTitle"),
);
</script>

<template>
  <EditorDrawer
    :title="title"
    :sections="[{ id: 'publish', label: title }]"
    :icon="library ? 'nav-bibliothek' : 'nav-marketplace'"
    :close-to="closeTo"
    :unsaved="unsaved"
    :busy="submit.isPending.value"
    width="820px"
  >
    <SkeletonSwitch :loading="loading">
      <template #skeleton>
        <FormSkeleton />
      </template>
      <InfoNote
        v-if="missing"
        tone="danger"
      >
        {{ t("marketplace.publish.packageMissing") }}
      </InfoNote>
      <form
        v-else
        ref="body"
        class="grid gap-5"
        novalidate
        @submit.prevent="step === 'review' ? send() : next()"
      >
        <StepIndicator
          :steps="steps"
          :current="step"
        />
        <InfoNote
          v-if="failure"
          tone="danger"
        >
          {{ failure }}
        </InfoNote>
        <PublishedBeforeNote
          v-if="step !== 'review'"
          :matches="before"
          :library="library"
          @version="continueAsVersion"
        />
        <PublishContentsStep
          v-if="step === 'contents'"
          v-model:form="form"
          :errors="errors"
          :new-version="newVersion"
          :refused="refused"
        />
        <PublishDetailsStep
          v-else-if="step === 'details'"
          v-model:form="form"
          :errors="errors"
          :new-version="newVersion"
          :library="library"
          :can-keep-cover="newVersion && !!basis?.versions.some((version) => version.cover)"
        />
        <PublishReviewStep
          v-else
          v-model:form="form"
          :errors="errors"
          :listed="newVersion && !!basis?.listed"
          :library="library"
          :official="official"
        />
      </form>
    </SkeletonSwitch>

    <template #footer="{ close }">
      <BaseButton
        class="shrink-0 md:min-w-36"
        :disabled="submit.isPending.value"
        @click="step === 'contents' ? close() : back()"
      >
        {{ step === "contents" ? t("common.actions.cancel") : t("common.actions.back") }}
      </BaseButton>
      <BaseButton
        v-if="step !== 'review'"
        variant="primary"
        icon="ui-chevron-right"
        class="min-w-0 flex-1 md:flex-none"
        :disabled="missing || loading"
        data-track="marketplace.publish.next"
        @click="next"
      >
        {{ t("marketplace.publish.next") }}
      </BaseButton>
      <BaseButton
        v-else
        variant="primary"
        :icon="library ? 'nav-bibliothek' : 'nav-marketplace'"
        class="min-w-0 flex-1 md:flex-none"
        :loading="submit.isPending.value"
        :data-track="library ? 'marketplace.library.save' : 'marketplace.publish.send'"
        @click="send"
      >
        {{
          library
            ? t("marketplace.library.save")
            : official
              ? t("marketplace.publish.sendOfficial")
              : newVersion
                ? t("marketplace.publish.sendVersion")
                : t("marketplace.publish.send")
        }}
      </BaseButton>
    </template>
  </EditorDrawer>
</template>
