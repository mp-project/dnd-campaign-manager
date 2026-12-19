<script setup lang="ts">
/**
 * Writes a report to the team: bug, feedback or help, with a text, the picture of the page (drawn
 * when the dialog opens, without the dialog) and the tab's recent log. Both attachments are shown
 * before sending and can be left out: chosen for bugs and feedback, not for help. The text stays
 * when the dialog is closed, the picture is drawn anew.
 */
import { computed, reactive, ref, shallowRef, useTemplateRef, watch } from "vue";
import { useRoute } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import TextArea from "@/components/base/TextArea.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { campaignIdOfParam } from "@/core/campaign/campaign";
import { errorMessageKey } from "@/core/api/errors";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { reportError } from "@/core/log";
import { recentLog, type RecentLogEntry } from "@/core/log/recentLog";
import { scrubAddress } from "@/core/telemetry/addressPrivacy";
import { focusFirstInvalid } from "@/core/ui/focusInvalid";
import { useToast } from "@/core/ui/toast";

import { createFeedbackReport, type FeedbackKind, uploadFeedbackScreenshot } from "../api";
import { drawPage, OUTSIDE_PICTURE, pictureOf, type Redaction } from "../screenshot";
import ScreenshotEditor from "./ScreenshotEditor.vue";

const open = defineModel<boolean>({ default: false });

const KINDS = ["BUG", "FEEDBACK", "SUPPORT"] as const satisfies readonly FeedbackKind[];
const MESSAGE_MIN = 10;
const MESSAGE_MAX = 5000;
/** The dialog moves in first; drawing the page keeps the browser busy for a moment. */
const DRAW_DELAY_MS = 350;

const { t, locale } = useAppI18n();
const { date } = useFormat();
const toast = useToast();
const route = useRoute();

const kind = ref<FeedbackKind>("BUG");
const message = ref("");
/** Null: as the kind suggests, until the switch was used. */
const chosen = reactive<{ screenshot: boolean | null; log: boolean | null }>({ screenshot: null, log: null });
const suggested = computed(() => kind.value !== "SUPPORT");
const withScreenshot = computed({ get: () => chosen.screenshot ?? suggested.value, set: (value) => (chosen.screenshot = value) });
const withLog = computed({ get: () => chosen.log ?? suggested.value, set: (value) => (chosen.log = value) });

const picture = shallowRef<HTMLCanvasElement | null>(null);
const pictureFailed = ref(false);
const redactions = ref<Redaction[]>([]);
const log = shallowRef<readonly RecentLogEntry[]>([]);
const page = ref("/");

const tried = ref(false);
const busy = ref(false);
const failure = ref<string | null>(null);
const form = useTemplateRef<HTMLFormElement>("form");

// i18n-dynamic: feedback.kinds.*
const kindOptions = computed(() => KINDS.map((value) => ({ value, label: t(`feedback.kinds.${value}.label`) })));
const messageError = computed(() => {
  const length = message.value.trim().length;
  if (length < MESSAGE_MIN) return t("feedback.message.tooShort", { min: MESSAGE_MIN });
  return length > MESSAGE_MAX ? t("feedback.message.tooLong", { max: MESSAGE_MAX }) : undefined;
});
/** Sending waits for a picture that is still being drawn, so it never goes missing unnoticed. */
const drawing = computed(() => withScreenshot.value && !picture.value && !pictureFailed.value);

let opening = 0;

watch(
  open,
  async (isOpen) => {
    if (!isOpen) return;
    const current = ++opening;
    page.value = scrubAddress(route.fullPath);
    log.value = [...recentLog()];
    picture.value = null;
    pictureFailed.value = false;
    redactions.value = [];
    failure.value = null;
    await new Promise((resolve) => setTimeout(resolve, DRAW_DELAY_MS));
    if (current !== opening || !open.value) return;
    try {
      const drawn = await drawPage();
      if (current === opening) picture.value = drawn;
    } catch (error) {
      reportError(error, { source: "feedback.screenshot" });
      if (current === opening) pictureFailed.value = true;
    }
  },
  { immediate: true },
);

async function send(): Promise<void> {
  tried.value = true;
  failure.value = null;
  if (messageError.value) {
    focusFirstInvalid(form.value);
    return;
  }
  if (busy.value || drawing.value) return;
  busy.value = true;
  try {
    const { id } = await createFeedbackReport({
      kind: kind.value,
      message: message.value.trim(),
      campaignId: campaignIdOfParam(route.params.campaign),
      page: page.value.slice(0, 500),
      client: {
        release: import.meta.env.VITE_APP_RELEASE || "dev",
        userAgent: navigator.userAgent.slice(0, 500) || "-",
        viewport: `${window.innerWidth}x${window.innerHeight} @${window.devicePixelRatio}`,
        language: locale.value,
      },
      log: withLog.value ? [...log.value] : null,
    });
    const complete = await sendPicture(id);
    toast.show(t(complete ? "feedback.sent" : "feedback.sentWithoutPicture"), complete ? {} : { tone: "info" });
    message.value = "";
    tried.value = false;
    chosen.screenshot = null;
    chosen.log = null;
    open.value = false;
  } catch (error) {
    reportError(error, { source: "feedback.send" });
    failure.value = t(errorMessageKey(error));
  } finally {
    busy.value = false;
  }
}

/** The report is stored by now, so a picture that fails only changes what the sender is told. */
async function sendPicture(reportId: string): Promise<boolean> {
  if (!withScreenshot.value || !picture.value) return true;
  try {
    await uploadFeedbackScreenshot(reportId, await pictureOf(picture.value, redactions.value));
    return true;
  } catch (error) {
    reportError(error, { source: "feedback.upload" });
    return false;
  }
}
</script>

<template>
  <ModalDialog
    v-model="open"
    :title="t('feedback.title')"
    width="760px"
    :busy="busy"
    sticky-footer
  >
    <form
      id="feedback-form"
      ref="form"
      class="space-y-5"
      novalidate
      v-bind="{ [OUTSIDE_PICTURE]: '' }"
      @submit.prevent="send"
    >
      <SegmentedControl
        v-model="kind"
        :options="kindOptions"
        :label="t('feedback.kind')"
        :disabled="busy"
      />
      <FormField
        :label="t(`feedback.kinds.${kind}.question`)"
        :hint="t(`feedback.kinds.${kind}.hint`)"
        :error="tried ? messageError : undefined"
        required
      >
        <template #default="{ id, invalid, describedby, required }">
          <TextArea
            :id="id"
            v-model="message"
            :rows="5"
            :invalid="invalid"
            :aria-describedby="describedby"
            :aria-required="required"
          />
        </template>
      </FormField>

      <section class="card p-4">
        <ToggleSwitch
          v-model="withScreenshot"
          :label="t('feedback.screenshot.label')"
          :description="t('feedback.screenshot.description')"
          :disabled="busy"
        />
        <div
          v-if="withScreenshot"
          class="mt-3"
        >
          <InfoNote
            v-if="pictureFailed"
            tone="warn"
          >
            {{ t("feedback.screenshot.failed") }}
          </InfoNote>
          <ScreenshotEditor
            v-else-if="picture"
            v-model:redactions="redactions"
            :picture="picture"
          />
          <Skeleton
            v-else
            shape="block"
            height="14rem"
          />
        </div>
      </section>

      <section class="card p-4">
        <ToggleSwitch
          v-model="withLog"
          :label="t('feedback.log.label')"
          :description="t('feedback.log.description')"
          :disabled="busy"
        />
        <details
          v-if="withLog"
          class="mt-3"
        >
          <summary class="min-h-11 cursor-pointer py-2.5 text-ink-2">
            {{ t("feedback.log.show", log.length, { count: log.length }) }}
          </summary>
          <ol
            v-if="log.length"
            class="max-h-60 overflow-auto rounded-control bg-parchment-sunk p-3 font-mono text-xs"
          >
            <li
              v-for="(entry, index) in log"
              :key="index"
              class="break-words whitespace-pre-wrap"
              :class="{ 'text-danger': entry.level === 'error' }"
            >
              {{ date(entry.at, "time") }} {{ entry.level }} {{ entry.message }}
            </li>
          </ol>
        </details>
      </section>

      <p class="meta">
        {{ t("feedback.privacy") }}
      </p>
      <InfoNote
        v-if="failure"
        tone="danger"
        announce
      >
        {{ failure }}
      </InfoNote>
    </form>
    <template #footer>
      <BaseButton
        variant="ghost"
        :disabled="busy"
        @click="open = false"
      >
        {{ t("common.actions.cancel") }}
      </BaseButton>
      <BaseButton
        type="submit"
        form="feedback-form"
        variant="primary"
        :loading="busy || (tried && drawing)"
      >
        {{ t("feedback.send") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>
