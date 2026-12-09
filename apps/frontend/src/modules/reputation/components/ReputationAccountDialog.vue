<script setup lang="ts">
/**
 * One account: whom it is with (opening that content), points and tier, how they went, a change by
 * hand (points and a note, cut off at −100/+100 by the server) and every change, newest first.
 * A change is taken back by the opposite change, once; nothing is deleted.
 */
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed, reactive, ref, watch } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import Badge from "@/components/base/Badge.vue";
import FormField from "@/components/base/FormField.vue";
import Icon from "@/components/base/Icon.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import TextArea from "@/components/base/TextArea.vue";
import TextInput from "@/components/base/TextInput.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import ReferenceName from "@/components/content/ReferenceName.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { campaignKey } from "@/core/api/queryClient";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useContentOpener } from "@/core/content/contentOpener";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { focusFirstInvalid } from "@/core/ui/focusInvalid";
import { useToast } from "@/core/ui/toast";

import { adjustReputation, type ReputationEntry, type ReputationTier, reverseReputationEntry } from "../api";
import { useReputationErrorText } from "../errors";
import { clampPoints, parseSigned, REPUTATION_MAX, REPUTATION_MIN, signed, SUBJECT_ICONS, tierOf } from "../model";
import { useReputationPoints } from "../points";
import { reputationAccountQuery } from "../queries";
import { useEntrySource } from "../source";
import ReputationMeter from "./ReputationMeter.vue";
import ReputationTierBadge from "./ReputationTierBadge.vue";
import ReputationTrend from "./ReputationTrend.vue";

const NOTE_MAX = 500;
const STEPS = [-10, -5, -1, 1, 5, 10] as const;

const open = defineModel<boolean>({ required: true });
const props = defineProps<{ campaignId: string; accountId: string; writable: boolean }>();

const { t } = useAppI18n();
const format = useFormat();
const toast = useToast();
const errorText = useReputationErrorText();
const opener = useContentOpener();
const queryClient = useQueryClient();
const pointsText = useReputationPoints();

const query = useCampaignQuery(() => props.campaignId, (id) => reputationAccountQuery(id, props.accountId));
const account = computed(() => query.data.value);

/**
 * Points after every change, oldest first; an account opened without start points began at 0
 * (only known when every change is loaded: a long history sends the newest ones).
 */
const series = computed(() => {
  const entries = [...(account.value?.entries ?? [])].reverse();
  const values = entries.map((entry) => entry.pointsAfter);
  const complete = entries.length === account.value?.entryCount;
  return complete && entries[0]?.source !== "START" ? [0, ...values] : values;
});

// i18n-dynamic: reputation.tiers.*
const tierName = (tier: ReputationTier) => t(`reputation.tiers.${tier}`);

const formId = "reputation-adjust";
const form = reactive({ delta: "", note: "" });
const errors = reactive<{ delta?: string; note?: string }>({});
const failure = ref("");
const busy = ref(false);
watch(
  () => props.accountId,
  () => {
    Object.assign(form, { delta: "", note: "" });
    delete errors.delta;
    delete errors.note;
    failure.value = "";
  },
);

const delta = computed(() => parseSigned(form.delta));
/** What the change would lead to, cut off at the limits like the server does. */
const preview = computed(() => {
  if (!account.value || delta.value === null || delta.value === 0) return null;
  const points = clampPoints(account.value.points + delta.value);
  return {
    points,
    tier: tierOf(points).tier,
    tierChanged: tierOf(points).tier !== account.value.tier,
    cut: points !== account.value.points + delta.value,
  };
});

function step(by: number): void {
  const next = clampPoints((account.value?.points ?? 0) + (delta.value ?? 0) + by) - (account.value?.points ?? 0);
  form.delta = next === 0 ? "" : signed(next).replace("−", "-").replace("±", "");
  delete errors.delta;
}

const adjustMutation = useMutation({
  mutationFn: (body: { delta: number; note: string }) => adjustReputation(props.campaignId, props.accountId, body),
});
const reverseMutation = useMutation({
  mutationFn: (entryId: string) => reverseReputationEntry(props.campaignId, props.accountId, entryId),
});

const reload = () => queryClient.invalidateQueries({ queryKey: campaignKey(props.campaignId, "reputation") });

function check(): boolean {
  const span = REPUTATION_MAX - REPUTATION_MIN;
  errors.delta =
    delta.value === null || delta.value === 0
      ? t("reputation.adjust.errors.delta")
      : Math.abs(delta.value) > span
        ? t("reputation.adjust.errors.deltaRange", { max: span })
        : undefined;
  const note = form.note.trim();
  errors.note = !note ? t("reputation.adjust.errors.noteRequired") : note.length > NOTE_MAX ? t("reputation.errors.noteTooLong", { max: NOTE_MAX }) : undefined;
  return !errors.delta && !errors.note;
}

async function adjust(event: Event): Promise<void> {
  if (busy.value) return;
  if (!check()) {
    focusFirstInvalid(event.target as HTMLFormElement);
    return;
  }
  busy.value = true;
  failure.value = "";
  try {
    const before = account.value?.tier;
    const after = await adjustMutation.mutateAsync({ delta: delta.value!, note: form.note.trim() });
    Object.assign(form, { delta: "", note: "" });
    if (before && after.tier !== before) {
      toast.show(t("reputation.adjust.tierChanged", { name: after.subject.name, tier: tierName(after.tier) }), { tone: "ok" });
    }
    await reload();
  } catch (error) {
    failure.value = errorText(error);
    // The points may have changed meanwhile (another change, a limit): show the current state.
    await reload();
  } finally {
    busy.value = false;
  }
}

/** The entry asked about before taking it back (a second click confirms). */
const confirming = ref<string | null>(null);
const reversing = ref<string | null>(null);
async function reverse(entry: ReputationEntry): Promise<void> {
  if (confirming.value !== entry.id) {
    confirming.value = entry.id;
    return;
  }
  reversing.value = entry.id;
  try {
    const before = account.value?.tier;
    const after = await reverseMutation.mutateAsync(entry.id);
    await reload();
    toast.show(
      before && after.tier !== before
        ? `${t("reputation.entries.reversed")} ${t("reputation.adjust.tierChanged", { name: after.subject.name, tier: tierName(after.tier) })}`
        : t("reputation.entries.reversed"),
      { tone: "ok" },
    );
  } catch (error) {
    toast.show(errorText(error), { tone: "danger" });
    await reload();
  } finally {
    reversing.value = null;
    confirming.value = null;
  }
}

/** How an entry came about. */
// i18n-dynamic: reputation.sources.*
const sourceOf = useEntrySource();
/** Opens the content that booked a change (a quest) where the viewer may. */
const openerOfSource = (source: { assetId: string; assetType: string }) => {
  const asset = { id: source.assetId, assetType: source.assetType };
  return opener.canOpen(asset) ? () => opener.open(asset) : null;
};
const reversible = (entry: ReputationEntry) => props.writable && !entry.reversesEntryId && !entry.reversedByEntryId && entry.delta !== 0;

// i18n-dynamic: reputation.subjectTypes.*
const subjectLabel = computed(() => (account.value ? t(`reputation.subjectTypes.${account.value.subject.type}`) : ""));
function openSubject(): void {
  const subject = account.value?.subject;
  if (subject) opener.open({ id: subject.assetId, assetType: subject.type });
}
</script>

<template>
  <ModalDialog
    v-model="open"
    :title="account?.subject.name ?? t('reputation.dialog.title')"
    width="720px"
    :busy="busy || reversing !== null"
  >
    <SkeletonSwitch :loading="query.isPending.value">
      <template #skeleton>
        <div class="flex flex-col gap-3">
          <Skeleton shape="heading" />
          <Skeleton shape="block" />
          <Skeleton shape="text" />
        </div>
      </template>
      <InfoNote
        v-if="query.isError.value"
        tone="danger"
      >
        {{ errorText(query.error.value) }}
      </InfoNote>
      <div
        v-else-if="account"
        class="@container flex flex-col gap-5"
      >
        <div class="flex flex-wrap items-center gap-2 text-ink-2">
          <Icon
            :name="SUBJECT_ICONS[account.subject.type]"
            :size="20"
          />
          <span>{{ subjectLabel }}</span>
          <Badge
            v-if="account.subject.status === 'ARCHIVED'"
            tone="neutral"
          >
            {{ t("reputation.subjectArchived") }}
          </Badge>
          <BaseButton
            v-if="opener.canOpen({ id: account.subject.assetId, assetType: account.subject.type })"
            variant="quiet"
            size="xs"
            icon-right="aktion-weiter"
            @click="openSubject"
          >
            {{ t("reputation.dialog.openSubject") }}
          </BaseButton>
        </div>

        <ReputationMeter
          :points="account.points"
          :tier="account.tier"
          large
        />
        <section v-if="series.length > 1">
          <h3 class="mb-2 text-[1rem] font-semibold text-ink">
            {{ t("reputation.dialog.trend") }}
          </h3>
          <ReputationTrend
            :values="series"
            large
          />
        </section>

        <form
          v-if="writable"
          :id="formId"
          novalidate
          class="card-sunk flex flex-col gap-3 p-4"
          data-track="reputation.adjust"
          @submit.prevent="adjust"
        >
          <h3 class="text-[1rem] font-semibold text-ink">
            {{ t("reputation.adjust.title") }}
          </h3>
          <div class="flex flex-wrap gap-1">
            <BaseButton
              v-for="by in STEPS"
              :key="by"
              variant="secondary"
              size="xs"
              :disabled="busy"
              :data-track-detail="String(by)"
              data-track="reputation.step"
              @click="step(by)"
            >
              {{ signed(by) }}
            </BaseButton>
          </div>
          <div class="grid gap-3 @md:grid-cols-[10rem_1fr]">
            <FormField
              v-slot="field"
              :label="t('reputation.adjust.delta')"
              :error="errors.delta"
              required
            >
              <TextInput
                :id="field.id"
                v-model="form.delta"
                inputmode="numeric"
                autocomplete="off"
                :invalid="field.invalid"
                :aria-describedby="field.describedby"
                :aria-required="field.required"
              />
            </FormField>
            <FormField
              v-slot="field"
              :label="t('reputation.adjust.note')"
              :hint="t('reputation.adjust.noteHint')"
              :error="errors.note"
              required
            >
              <TextArea
                :id="field.id"
                v-model="form.note"
                :rows="2"
                :invalid="field.invalid"
                :aria-describedby="field.describedby"
                :aria-required="field.required"
              />
            </FormField>
          </div>
          <p
            v-if="preview"
            class="flex flex-wrap items-center gap-2 text-ink-2"
            aria-live="polite"
          >
            <span>{{ t("reputation.adjust.preview", { points: pointsText(preview.points) }) }}</span>
            <ReputationTierBadge :tier="preview.tier" />
            <span v-if="preview.cut">{{ t("reputation.adjust.cut") }}</span>
            <strong
              v-if="preview.tierChanged"
              class="w-full font-semibold text-ink"
            >{{ t("reputation.adjust.tierChange", { from: tierName(account.tier), to: tierName(preview.tier) }) }}</strong>
          </p>
          <InfoNote
            v-if="failure"
            tone="danger"
            announce
          >
            {{ failure }}
          </InfoNote>
          <div class="flex justify-end">
            <BaseButton
              variant="primary"
              type="submit"
              icon="ui-scale"
              :loading="busy"
            >
              {{ t("reputation.adjust.submit") }}
            </BaseButton>
          </div>
        </form>

        <section>
          <h3 class="mb-2 text-[1rem] font-semibold text-ink">
            {{ t("reputation.entries.title", { count: account.entryCount }) }}
          </h3>
          <p
            v-if="!account.entries.length"
            class="text-ink-2"
          >
            {{ t("reputation.entries.empty") }}
          </p>
          <ol
            v-else
            class="flex flex-col divide-y divide-line"
          >
            <li
              v-for="entry in account.entries"
              :key="entry.id"
              class="flex flex-col gap-1 py-2 @md:flex-row @md:items-start @md:gap-4"
              :class="entry.reversedByEntryId ? 'opacity-70' : ''"
            >
              <div class="flex shrink-0 flex-wrap items-baseline gap-x-2 @md:w-40 @md:flex-col @md:gap-0">
                <span
                  class="font-semibold tabular-nums text-ink"
                  :class="entry.reversedByEntryId ? 'line-through' : ''"
                >{{ pointsText(entry.delta) }}</span>
                <span class="text-[0.875rem] text-ink-2 tabular-nums">{{ t("reputation.entries.after", { points: pointsText(entry.pointsAfter) }) }}</span>
              </div>
              <div class="min-w-0 flex-1">
                <p class="flex flex-wrap items-center gap-2 text-[0.875rem] text-ink-2">
                  <span v-if="entry.sourceAsset && sourceOf.aroundSource(entry)">{{ sourceOf.aroundSource(entry)!.before }}<ReferenceName
                    :name="entry.sourceAsset.name"
                    :open="openerOfSource(entry.sourceAsset)"
                  />{{ sourceOf.aroundSource(entry)!.after }}</span>
                  <span v-else>{{ sourceOf(entry) }}</span>
                  <time
                    :datetime="entry.createdAt"
                    :title="format.date(entry.createdAt, 'dateTime')"
                  >{{ format.relative(entry.createdAt) }}</time>
                  <Badge
                    v-if="entry.reversedByEntryId"
                    tone="outline"
                  >
                    {{ t("reputation.entries.wasReversed") }}
                  </Badge>
                </p>
                <p
                  v-if="entry.note"
                  class="whitespace-pre-line text-ink"
                >
                  {{ entry.note }}
                </p>
              </div>
              <div
                v-if="reversible(entry)"
                class="flex shrink-0 items-center gap-1"
              >
                <BaseButton
                  :variant="confirming === entry.id ? 'danger' : 'quiet'"
                  size="xs"
                  :loading="reversing === entry.id"
                  :disabled="reversing !== null && reversing !== entry.id"
                  @click="reverse(entry)"
                >
                  {{ confirming === entry.id ? t("reputation.entries.confirmReverse") : t("reputation.entries.reverse") }}
                </BaseButton>
                <BaseButton
                  v-if="confirming === entry.id && reversing !== entry.id"
                  variant="ghost"
                  size="xs"
                  @click="confirming = null"
                >
                  {{ t("common.actions.cancel") }}
                </BaseButton>
              </div>
            </li>
          </ol>
        </section>
      </div>
    </SkeletonSwitch>
  </ModalDialog>
</template>
