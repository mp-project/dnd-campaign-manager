<script setup lang="ts">
/**
 * A ruleset's official content (`/offiziell/:ruleset`, administrators): what a new version would
 * change since the newest one (the workbench compared with it), releasing a version (label and
 * note; campaigns holding an older one are offered it, new campaigns take it), the versions with
 * who released them and their files, the ruleset's texts and status, and deleting it while nothing
 * names it (its workbench goes along).
 */
import { fromShortId, toRefSegment } from "@dnd/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, reactive, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import StatusBadge from "@/components/base/StatusBadge.vue";
import TextArea from "@/components/base/TextArea.vue";
import TextInput from "@/components/base/TextInput.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import EmptyState from "@/components/page/EmptyState.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import PageHeader from "@/components/page/PageHeader.vue";
import SectionCard from "@/components/page/SectionCard.vue";
import VersionConflictNote from "@/components/page/VersionConflictNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { globalKey } from "@/core/api/queryClient";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { focusFirstInvalid } from "@/core/ui/focusInvalid";
import { useToast } from "@/core/ui/toast";
import { useVersionedForm } from "@/core/ui/versionedForm";
import { historyFieldKey } from "@/modules/history/fields";

import { deleteRuleset, downloadOfficialRelease, type OfficialRelease, releaseOfficialVersion, setUpWorkbench, updateRuleset } from "../api";
import { reasonOf, useOfficialErrorText } from "../errors";
import { officialChangesQuery, officialReleasesQuery, officialRulesetsQuery } from "../queries";
import { checkRulesetDetails, type RulesetErrors, rulesetChangesOf, rulesetDetailsOf } from "../rulesetEditing";

const { t } = useAppI18n();
const format = useFormat();
const toast = useToast();
const route = useRoute();
const router = useRouter();
const queryClient = useQueryClient();
const errorText = useOfficialErrorText();
const reloadOfficial = () => queryClient.invalidateQueries({ queryKey: globalKey("official") });

const rulesetId = computed(() => (typeof route.params.ruleset === "string" ? fromShortId(route.params.ruleset) : null));
const rulesets = useQuery(officialRulesetsQuery);
const ruleset = computed(() => rulesets.data.value?.data.find((entry) => entry.id === rulesetId.value) ?? null);
const hasWorkbench = computed(() => Boolean(ruleset.value?.workbench));
const releases = useQuery(computed(() => ({ ...officialReleasesQuery(rulesetId.value ?? ""), enabled: Boolean(rulesetId.value) })));
const changes = useQuery(computed(() => ({ ...officialChangesQuery(rulesetId.value ?? ""), enabled: hasWorkbench.value })));

const workbenchPath = computed(() => {
  const workbench = ruleset.value?.workbench;
  return workbench ? `/k/${toRefSegment(workbench.campaignId, workbench.slug)}` : null;
});

const setUp = useMutation({
  mutationFn: () => setUpWorkbench(rulesetId.value as string),
  onSuccess: async () => {
    await reloadOfficial();
    toast.show(t("official.workbench.setUpToast", { name: ruleset.value?.name ?? "" }));
  },
  onError: (error) => toast.show(errorText(error), { tone: "danger" }),
});

/** The changes by kind, in the order the API lists them. */
const changeGroups = computed(() => {
  const groups = new Map<string, NonNullable<typeof changes.data.value>["entries"]>();
  for (const entry of changes.data.value?.entries ?? []) groups.set(entry.file, [...(groups.get(entry.file) ?? []), entry]);
  return [...groups.entries()].map(([file, entries]) => ({ file, entries }));
});

function kindLabel(file: string, count: number): string {
  // i18n-dynamic: import-export.files.*
  return t(`import-export.files.${file}` as never, count, { count: format.number(count) });
}

function fieldsOf(fields: readonly string[]): string {
  // i18n-dynamic: history.fields.*
  return format.list(fields.map((field) => t(historyFieldKey("", field) as never)));
}

// i18n-dynamic: official.changes.kinds.*
const changeLabel = (change: string) => t(`official.changes.kinds.${change}` as never);

const release = reactive({ label: "", note: "" });
const releaseErrors = reactive<{ label?: string; note?: string }>({});
const releaseForm = ref<HTMLFormElement | null>(null);
const sendRelease = useMutation({
  mutationFn: () => releaseOfficialVersion(rulesetId.value as string, { label: release.label.trim(), note: release.note.trim() || null }),
  onSuccess: async (answer) => {
    release.label = "";
    release.note = "";
    await reloadOfficial();
    toast.show(
      answer.status === "READY" ? t("official.release.releasedToast", { label: answer.label }) : t("official.release.failedToast", { label: answer.label }),
      { tone: answer.status === "READY" ? "ok" : "danger" },
    );
  },
  onError: (error) => {
    if (reasonOf(error) === "labelTaken") releaseErrors.label = t("official.errors.labelTaken");
    else toast.show(errorText(error), { tone: "danger" });
  },
});

function submitRelease(): void {
  releaseErrors.label = !release.label.trim()
    ? t("official.release.labelRequired")
    : release.label.trim().length > 20
      ? t("official.release.tooLong", { max: 20 })
      : undefined;
  releaseErrors.note = release.note.trim().length > 2000 ? t("official.release.tooLong", { max: 2000 }) : undefined;
  if (releaseErrors.label || releaseErrors.note) {
    if (releaseForm.value) focusFirstInvalid(releaseForm.value);
    return;
  }
  sendRelease.mutate();
}

const download = useMutation({
  mutationFn: (entry: OfficialRelease) => downloadOfficialRelease(entry, ruleset.value?.code ?? "official"),
  onError: (error) => toast.show(t(errorMessageKey(error)), { tone: "danger" }),
});

function countOf(entry: OfficialRelease): number {
  return Object.values(entry.counts ?? {}).reduce((sum, value) => sum + value, 0);
}

const editing = useVersionedForm({
  stored: () => (ruleset.value ? rulesetDetailsOf(ruleset.value) : null),
  blank: () => ({ name: "", description: "", attribution: "", status: "ACTIVE" as const }),
  key: () => ruleset.value?.id,
});
const details = editing.form;
const detailErrors = ref<RulesetErrors>({});
const detailsForm = ref<HTMLFormElement | null>(null);
const statusOptions = computed(() => [
  { value: "ACTIVE" as const, label: t("common.status.ACTIVE") },
  { value: "ARCHIVED" as const, label: t("common.status.ARCHIVED") },
]);

function detailError(key: keyof RulesetErrors): string | undefined {
  const error = detailErrors.value[key];
  if (error === "required") return t("official.rulesets.form.required");
  if (error === "tooLong") return t("official.rulesets.form.tooLong");
  return undefined;
}

async function saveDetails(): Promise<void> {
  const stored = ruleset.value;
  if (!stored) return;
  detailErrors.value = checkRulesetDetails(details);
  if (Object.keys(detailErrors.value).length > 0) {
    if (detailsForm.value) focusFirstInvalid(detailsForm.value);
    return;
  }
  const body = rulesetChangesOf(details, rulesetDetailsOf(stored), stored.version);
  if (!body) return;
  if (await editing.submit(() => updateRuleset(stored.id, body), { reload: reloadOfficial, messageOf: errorText })) {
    await reloadOfficial();
    toast.show(t("official.rulesets.savedToast"));
  }
}

const deleting = ref(false);
const inUse = computed(() => (ruleset.value ? ruleset.value.usage.campaigns + ruleset.value.usage.content > 0 : false));
const remove = useMutation({
  mutationFn: () => deleteRuleset(rulesetId.value as string),
  onSuccess: async () => {
    const name = ruleset.value?.name ?? "";
    deleting.value = false;
    await router.push({ name: "official-rulesets" });
    await reloadOfficial();
    toast.show(t("official.rulesets.deletedToast", { name }));
  },
  onError: (error) => toast.show(errorText(error), { tone: "danger" }),
});
</script>

<template>
  <SkeletonSwitch :loading="rulesets.isPending.value">
    <template #skeleton>
      <Skeleton
        shape="heading"
        class="mb-6 w-64"
      />
      <Skeleton
        shape="block"
        class="h-64"
      />
    </template>
    <InfoNote
      v-if="rulesets.isError.value"
      tone="danger"
    >
      {{ t(errorMessageKey(rulesets.error.value)) }}
    </InfoNote>
    <EmptyState
      v-else-if="!ruleset"
      icon="nav-inhalte"
      :text="t('official.rulesets.notFound')"
    />
    <template v-else>
      <PageHeader
        :title="ruleset.name"
        icon="nav-regelwerk"
        :subtitle="t('official.rulesets.codeEdition', { code: ruleset.code, year: ruleset.editionYear })"
        :breadcrumb="[
          { label: t('official.breadcrumb.account'), to: '/dashboard' },
          { label: t('official.title'), to: { name: 'official' } },
          { label: t('official.tabs.rulesets'), to: { name: 'official-rulesets' } },
          { label: ruleset.name },
        ]"
      >
        <template #actions>
          <BaseButton
            v-if="workbenchPath"
            icon="nav-kompendium"
            :to="workbenchPath"
            data-track="official.workbench.open"
          >
            {{ t("official.workbench.open") }}
          </BaseButton>
          <BaseButton
            v-else
            icon="aktion-hinzufuegen"
            :loading="setUp.isPending.value"
            data-track="official.workbench.setUp"
            @click="setUp.mutate()"
          >
            {{ t("official.workbench.setUp") }}
          </BaseButton>
        </template>
      </PageHeader>

      <div class="grid gap-5">
        <SectionCard
          :title="t('official.changes.title')"
          :subtitle="
            changes.data.value?.since
              ? t('official.changes.since', { label: changes.data.value.since.label })
              : t('official.changes.sinceNone')
          "
          icon="ui-refresh"
        >
          <InfoNote v-if="!hasWorkbench">
            {{ t("official.changes.noWorkbench") }}
          </InfoNote>
          <SkeletonSwitch
            v-else
            :loading="changes.isPending.value"
          >
            <template #skeleton>
              <Skeleton
                v-for="index in 3"
                :key="index"
                shape="text"
                class="mb-2"
              />
            </template>
            <InfoNote
              v-if="changes.isError.value"
              tone="danger"
            >
              {{ t(errorMessageKey(changes.error.value)) }}
            </InfoNote>
            <div
              v-else-if="changes.data.value"
              class="grid gap-4"
            >
              <p
                v-if="!changeGroups.length"
                class="text-ink-2"
              >
                {{ changes.data.value.since ? t("official.changes.none") : t("official.changes.empty") }}
              </p>
              <div
                v-for="group in changeGroups"
                :key="group.file"
              >
                <h3 class="mb-1 font-semibold text-ink">
                  {{ kindLabel(group.file, group.entries.length) }}
                </h3>
                <ul class="grid gap-1 text-sm">
                  <li
                    v-for="entry in group.entries"
                    :key="`${entry.assetId}:${entry.name}`"
                    class="flex flex-wrap items-baseline gap-x-2"
                  >
                    <span class="badge">{{ changeLabel(entry.change) }}</span>
                    <span class="text-ink">{{ entry.name }}</span>
                    <span
                      v-if="entry.fields.length"
                      class="text-ink-2"
                    >{{ fieldsOf(entry.fields) }}</span>
                  </li>
                </ul>
              </div>
              <p
                v-if="changeGroups.length || changes.data.value.unchanged"
                class="text-sm text-ink-2"
              >
                {{ t("official.changes.unchanged", changes.data.value.unchanged, { count: changes.data.value.unchanged }) }}
              </p>
            </div>
          </SkeletonSwitch>
        </SectionCard>

        <SectionCard
          v-if="hasWorkbench"
          :title="t('official.release.title')"
          :subtitle="t('official.release.subtitle')"
          icon="aktion-export"
        >
          <form
            ref="releaseForm"
            class="grid gap-4"
            novalidate
            data-track="official.release"
            @submit.prevent="submitRelease"
          >
            <FormField
              v-slot="f"
              :label="t('official.release.label')"
              :hint="t('official.release.labelHint')"
              :error="releaseErrors.label"
              required
            >
              <TextInput
                :id="f.id"
                v-model="release.label"
                :aria-describedby="f.describedby"
                :aria-required="f.required"
                :invalid="!!releaseErrors.label"
                :maxlength="20"
                class="max-w-xs"
              />
            </FormField>
            <FormField
              v-slot="f"
              :label="t('official.release.note')"
              :hint="t('official.release.noteHint')"
              :error="releaseErrors.note"
            >
              <TextArea
                :id="f.id"
                v-model="release.note"
                :aria-describedby="f.describedby"
                :invalid="!!releaseErrors.note"
                :rows="3"
              />
            </FormField>
            <div>
              <BaseButton
                type="submit"
                variant="primary"
                icon="aktion-export"
                :loading="sendRelease.isPending.value"
              >
                {{ t("official.release.submit") }}
              </BaseButton>
            </div>
          </form>
        </SectionCard>

        <SectionCard
          :title="t('official.releases.title')"
          icon="orig-buecher"
        >
          <SkeletonSwitch :loading="releases.isPending.value">
            <template #skeleton>
              <Skeleton
                v-for="index in 3"
                :key="index"
                shape="text"
                class="mb-2"
              />
            </template>
            <InfoNote
              v-if="releases.isError.value"
              tone="danger"
            >
              {{ t(errorMessageKey(releases.error.value)) }}
            </InfoNote>
            <div
              v-else-if="releases.data.value?.data.length"
              class="overflow-x-auto"
            >
              <table class="table w-full">
                <thead>
                  <tr>
                    <th>{{ t("official.releases.label") }}</th>
                    <th>{{ t("official.releases.status") }}</th>
                    <th>{{ t("official.releases.by") }}</th>
                    <th>{{ t("official.releases.at") }}</th>
                    <th>{{ t("official.releases.contents") }}</th>
                    <th>
                      <span class="sr-only">{{ t("official.releases.download") }}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="entry in releases.data.value.data"
                    :key="entry.id"
                  >
                    <td>
                      <span class="font-semibold">{{ entry.label }}</span>
                      <p
                        v-if="entry.note"
                        class="whitespace-pre-line text-sm text-ink-2"
                      >
                        {{ entry.note }}
                      </p>
                    </td>
                    <td><StatusBadge :status="entry.status" /></td>
                    <td>{{ entry.releasedByName ?? t("official.releases.unknown") }}</td>
                    <td>{{ format.date(entry.readyAt ?? entry.createdAt, "dateTime") }}</td>
                    <td>
                      {{ t("official.releases.records", countOf(entry), { count: format.number(countOf(entry)) }) }}
                      <span v-if="entry.sizeBytes !== null"> · {{ format.bytes(entry.sizeBytes) }}</span>
                    </td>
                    <td class="text-right">
                      <BaseButton
                        v-if="entry.status === 'READY'"
                        size="sm"
                        variant="ghost"
                        icon="aktion-export"
                        :loading="download.isPending.value && download.variables.value?.id === entry.id"
                        data-track="official.release.download"
                        @click="download.mutate(entry)"
                      >
                        {{ t("official.releases.download") }}
                      </BaseButton>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p
              v-else
              class="text-ink-2"
            >
              {{ t("official.releases.empty") }}
            </p>
          </SkeletonSwitch>
        </SectionCard>

        <SectionCard
          :title="t('official.rulesets.detailsTitle')"
          icon="aktion-bearbeiten"
        >
          <form
            ref="detailsForm"
            class="grid gap-4"
            novalidate
            data-track="official.ruleset.details"
            @submit.prevent="saveDetails"
          >
            <VersionConflictNote
              v-if="editing.conflict.value"
              :asked="editing.asked.value"
              @discard="editing.discard()"
              @keep="editing.keep(saveDetails)"
            />
            <FormField
              v-slot="f"
              name="name"
              :label="t('official.rulesets.form.name')"
              :error="detailError('name')"
              required
            >
              <TextInput
                :id="f.id"
                v-model="details.name"
                :aria-describedby="f.describedby"
                :aria-required="f.required"
                :invalid="!!detailError('name')"
                :maxlength="120"
              />
            </FormField>
            <FormField
              v-slot="f"
              name="description"
              :label="t('official.rulesets.form.description')"
              :error="detailError('description')"
            >
              <TextArea
                :id="f.id"
                v-model="details.description"
                :aria-describedby="f.describedby"
                :invalid="!!detailError('description')"
                :rows="3"
              />
            </FormField>
            <FormField
              v-slot="f"
              name="attribution"
              :label="t('official.rulesets.form.attribution')"
              :hint="t('official.rulesets.form.attributionHint')"
              :error="detailError('attribution')"
            >
              <TextArea
                :id="f.id"
                v-model="details.attribution"
                :aria-describedby="f.describedby"
                :invalid="!!detailError('attribution')"
                :rows="3"
              />
            </FormField>
            <FormField
              v-slot="f"
              name="status"
              :label="t('official.rulesets.form.status')"
              :hint="t('official.rulesets.form.statusHint')"
            >
              <SelectInput
                :id="f.id"
                v-model="details.status"
                :aria-describedby="f.describedby"
                :options="statusOptions"
                class="max-w-xs"
              />
            </FormField>
            <InfoNote
              v-if="editing.failure.value"
              tone="danger"
              announce
            >
              {{ editing.failure.value }}
            </InfoNote>
            <div>
              <BaseButton
                type="submit"
                icon="aktion-speichern"
                :loading="editing.busy.value"
                :disabled="!editing.dirty.value"
              >
                {{ t("common.actions.save") }}
              </BaseButton>
            </div>
          </form>
        </SectionCard>

        <SectionCard
          :title="t('official.rulesets.deleteTitle')"
          icon="aktion-loeschen"
        >
          <p class="mb-3 text-sm text-ink-2">
            {{
              inUse
                ? t("official.errors.rulesetInUse", { campaigns: ruleset.usage.campaigns, content: ruleset.usage.content })
                : t("official.rulesets.deleteHint")
            }}
          </p>
          <BaseButton
            variant="danger"
            icon="aktion-loeschen"
            :disabled="inUse"
            data-track="official.ruleset.delete"
            @click="deleting = true"
          >
            {{ t("official.rulesets.delete") }}
          </BaseButton>
        </SectionCard>
      </div>

      <ModalDialog
        v-model="deleting"
        :title="t('official.rulesets.deleteConfirmTitle', { name: ruleset.name })"
        :busy="remove.isPending.value"
      >
        <p>{{ t("official.rulesets.deleteConfirm") }}</p>
        <template #footer>
          <BaseButton
            :disabled="remove.isPending.value"
            @click="deleting = false"
          >
            {{ t("common.actions.cancel") }}
          </BaseButton>
          <BaseButton
            variant="danger"
            icon="aktion-loeschen"
            :loading="remove.isPending.value"
            @click="remove.mutate()"
          >
            {{ t("official.rulesets.delete") }}
          </BaseButton>
        </template>
      </ModalDialog>
    </template>
  </SkeletonSwitch>
</template>
