<script setup lang="ts">
/**
 * Writing a condition of a way, a scene's variant or a side scene's entry (`purpose`, which only
 * changes the texts): a tree of groups ("Alle davon"/"Eines davon", each with "nicht") and
 * tests (scene ended with an outcome, scene played, story flag set, quest in a state, reputation at
 * least at a tier), up to the API's depth. A missing flag is created right here (`FlagDialog`).
 * Below, the condition as it will read. "Übernehmen" hands it to whoever opened the dialog (the
 * canvas's draft, the storyline editor's form); nothing is stored here.
 */
import { computed, ref, watch } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import type { CampaignFlag } from "@/modules/campaign-state/api";
import FlagDialog from "@/modules/campaign-state/components/FlagDialog.vue";
import { campaignFlagsQuery } from "@/modules/campaign-state/queries";

import type { Storyline } from "../../api";
import { checkConditionTree, conditionOf, type EditGroup, editTreeOf, type EditTest } from "../../conditionEditing";
import { type ConditionNames, type StorylineCondition, useConditionReferences } from "../../conditions";
import ConditionTree from "../ConditionTree.vue";
import ConditionGroupEditor from "./ConditionGroupEditor.vue";
import type { ConditionPurpose } from "./purpose";

const open = defineModel<boolean>({ default: false });
const props = defineProps<{
  campaignId: string;
  storyline: Pick<Storyline, "sections" | "references">;
  condition: StorylineCondition | null;
  /** Says which way it is ("von … nach …"). */
  subtitle?: string;
  /** What the condition decides; words the hints. */
  purpose?: ConditionPurpose;
}>();
const emit = defineEmits<{ apply: [condition: StorylineCondition | null] }>();

const { t } = useAppI18n();
const flagsQuery = useCampaignQuery(() => props.campaignId, campaignFlagsQuery);
const flags = computed(() => flagsQuery.data.value ?? []);

const root = ref<EditGroup>(editTreeOf(props.condition));
const tried = ref(false);
watch(open, (now) => {
  if (!now) return;
  root.value = editTreeOf(props.condition);
  tried.value = false;
});

const issues = computed(() => checkConditionTree(root.value, props.storyline.sections));
const shownIssues = computed(() => (tried.value ? issues.value : new Map<string, string>()));
const result = computed(() => (issues.value.size === 0 ? conditionOf(root.value) : null));
const references = useConditionReferences(
  () => props.campaignId,
  () => props.storyline.references,
  () => [result.value],
);
const names = computed<ConditionNames>(() => ({ sections: props.storyline.sections, references: references.value, flags: flags.value }));

function apply(): void {
  tried.value = true;
  if (issues.value.size > 0) return;
  emit("apply", result.value);
  open.value = false;
}

function clear(): void {
  emit("apply", null);
  open.value = false;
}

/** A new flag is made for this test and chosen in it at once. */
const flagFor = ref<EditTest | null>(null);
const flagOpen = ref(false);
function createFlag(test: EditTest): void {
  flagFor.value = test;
  flagOpen.value = true;
}
function flagCreated(flag: CampaignFlag): void {
  if (flagFor.value) flagFor.value.flagId = flag.id;
  flagFor.value = null;
}
</script>

<template>
  <ModalDialog
    v-model="open"
    :title="t('storylines.conditionEditor.title')"
    width="760px"
    full-on-mobile
  >
    <div class="@container flex flex-col gap-4">
      <p
        v-if="subtitle"
        class="text-ink-2"
      >
        {{ subtitle }}
      </p>
      <p class="meta">
        <!-- i18n-dynamic: storylines.conditionEditor.purposes.* -->
        {{ t(`storylines.conditionEditor.purposes.${purpose ?? "WAY"}.hint`) }}
      </p>
      <ConditionGroupEditor
        :group="root"
        :campaign-id="campaignId"
        :sections="storyline.sections"
        :flags="flags"
        :errors="shownIssues"
        :level="0"
        :purpose="purpose ?? 'WAY'"
        @create-flag="createFlag"
      />
      <section
        v-if="result"
        class="flex flex-col gap-2"
      >
        <h3 class="label">
          {{ t("storylines.conditionEditor.preview") }}
        </h3>
        <div class="rounded-control border border-earth/50 bg-parchment p-3">
          <ConditionTree
            :condition="result"
            :names="names"
          />
        </div>
      </section>
      <p
        v-else-if="tried && issues.size"
        class="text-danger"
        role="alert"
      >
        {{ t("storylines.conditionEditor.errors.check") }}
      </p>
    </div>
    <template #footer>
      <BaseButton
        v-if="condition"
        variant="ghost"
        icon="aktion-loeschen"
        class="mr-auto"
        @click="clear"
      >
        {{ t("storylines.conditionEditor.clear") }}
      </BaseButton>
      <BaseButton @click="open = false">
        {{ t("common.actions.cancel") }}
      </BaseButton>
      <BaseButton
        variant="primary"
        icon="aktion-speichern"
        @click="apply"
      >
        {{ t("storylines.conditionEditor.apply") }}
      </BaseButton>
    </template>
  </ModalDialog>
  <FlagDialog
    v-model="flagOpen"
    :campaign-id="campaignId"
    :flag="null"
    @created="flagCreated"
  />
</template>
