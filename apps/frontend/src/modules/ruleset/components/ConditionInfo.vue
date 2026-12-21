<script setup lang="ts">
/**
 * A condition's name that explains itself: a tap opens a dialog with what the condition does in the
 * campaign's edition and the way to the rules lookup. Used where conditions show (a character's
 * live state); the slot replaces the shown name (e.g. "Erschöpfung 2").
 */
import { computed, ref } from "vue";
import { useRoute } from "vue-router";

import BaseButton from "@/components/base/BaseButton.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useAppI18n } from "@/core/i18n";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { CONDITIONS } from "@/core/rules/vocabulary";

import { chapterOf, type Condition } from "../rulebook";
import { useRulebook } from "../useRulebook";
import RuleText from "./RuleText.vue";

/** A condition code; one the app doesn't know shows as stored, without explanation. */
const props = defineProps<{ condition: string }>();

const { t } = useAppI18n();
const route = useRoute();
const rules = useRuleLabels();
const rulebook = useRulebook();
const { segment } = useCurrentCampaign();
const open = ref(false);

const known = computed(() => (CONDITIONS as readonly string[]).includes(props.condition));
const name = computed(() => rules.condition(props.condition));
const rulebookRoute = computed(() => ({
  name: route.meta.area === "player" ? "player-rulebook" : "campaign-rulebook",
  params: { campaign: segment.value ?? "" },
  query: { kapitel: chapterOf("conditions").slug, abschnitt: props.condition },
}));
</script>

<template>
  <span v-if="!known"><slot>{{ name }}</slot></span>
  <button
    v-else
    type="button"
    class="cursor-help underline decoration-dotted underline-offset-2"
    :aria-label="t('ruleset.conditionInfo', { condition: name })"
    @click="open = true"
  >
    <slot>{{ name }}</slot>
  </button>
  <ModalDialog
    v-model="open"
    :title="name"
    width="480px"
  >
    <RuleText :text="rulebook.conditionText(condition as Condition)" />
    <template #footer>
      <BaseButton
        variant="ghost"
        icon="nav-regelwerk"
        :to="rulebookRoute"
        @click="open = false"
      >
        {{ t("ruleset.openInRulebook") }}
      </BaseButton>
      <BaseButton @click="open = false">
        {{ t("common.actions.close") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>
