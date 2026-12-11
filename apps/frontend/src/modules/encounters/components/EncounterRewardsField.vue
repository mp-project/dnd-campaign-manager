<script setup lang="ts">
/**
 * The reward: experience from the monsters or an own value, coins per currency and items with their
 * quantity (numbers or dice, rolled at the table), anything else as text, and the group's reputation
 * per faction, person or place on victory and on defeat. A victory or defeat books it; a subject
 * without a reputation account gets nothing, which the rows say.
 */
import { computed } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import TextArea from "@/components/base/TextArea.vue";
import TextInput from "@/components/base/TextInput.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { useCampaignFeatures } from "@/core/campaign/campaignFeatures";
import { useAppI18n } from "@/core/i18n";
import { useCan } from "@/core/permissions/useCan";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { CURRENCIES } from "@/core/rules/vocabulary";
import { freeKey } from "@/core/ui/formRows";
import { useReputationAccounts } from "@/modules/reputation/subject";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";

import type { EncounterForm } from "../encounterEditing";

const form = defineModel<EncounterForm>("form", { required: true });
const props = defineProps<{ campaignId: string; errors: Record<string, string> }>();

const { t } = useAppI18n();
const rules = useRuleLabels();
const { can } = useCan();
const error = (path: string) => props.errors[path] ?? "";

/** Whether the campaign keeps a reputation; without it nothing is booked. */
const features = useCampaignFeatures();
const reputationOn = computed(() => features.isOn("reputation"));
const accounts = useReputationAccounts(() => reputationOn.value && can("reputation.read"));
/** A subject without an account gets nothing (known once the accounts are loaded). */
const withoutAccount = (assetId: string | null) => !!assetId && !!accounts.query.data.value && !accounts.bySubject.value.has(assetId);

function addItem(): void {
  form.value.rewardItems = [...form.value.rewardItems, { key: freeKey("r", form.value.rewardItems), itemAssetId: null, quantity: "1" }];
}
function addReputation(): void {
  form.value.reputation = [...form.value.reputation, { key: freeKey("rep", form.value.reputation), subjectAssetId: null, victory: "", defeat: "" }];
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <div class="flex flex-col gap-3">
      <ToggleSwitch
        v-model="form.experienceFromMonsters"
        :label="t('encounters.editor.experienceFromMonsters')"
        :description="t('encounters.editor.experienceFromMonstersHint')"
      />
      <div
        v-if="!form.experienceFromMonsters"
        class="grid gap-4 md:grid-cols-3"
      >
        <FormField
          v-slot="f"
          :label="t('encounters.editor.experience')"
          name="experience"
          :hint="t('encounters.editor.experienceHint')"
          :error="error('rewards.experience')"
        >
          <TextInput
            :id="f.id"
            v-model="form.experience"
            inputmode="numeric"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
      </div>
    </div>

    <fieldset class="flex min-w-0 flex-col gap-3">
      <legend class="text-sm font-semibold text-ink">
        {{ t("encounters.editor.coins") }}
      </legend>
      <p class="meta">
        {{ t("encounters.editor.diceHint") }}
      </p>
      <div class="grid grid-cols-2 gap-4 md:grid-cols-3">
        <FormField
          v-for="currency in CURRENCIES"
          :key="currency"
          v-slot="f"
          :label="rules.currency(currency)"
          name="coins"
          :error="error(`rewards.coins.${currency}`)"
        >
          <TextInput
            :id="f.id"
            v-model="form.coins[currency]"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
      </div>
    </fieldset>

    <fieldset class="flex min-w-0 flex-col gap-3">
      <legend class="text-sm font-semibold text-ink">
        {{ t("encounters.editor.rewardItems") }}
      </legend>
      <p
        v-if="error('rewards.items')"
        class="text-danger"
        role="alert"
      >
        {{ error("rewards.items") }}
      </p>
      <div
        v-for="(row, index) in form.rewardItems"
        :key="row.key"
        class="card-sunk grid gap-3 p-3 md:grid-cols-[minmax(0,1fr)_8rem_auto] md:items-start"
      >
        <FormField
          :label="t('encounters.editor.item')"
          name="rewardItems"
          required
          :error="error(`rewards.items.${row.key}.item`)"
          class="min-w-0"
        >
          <ContentReferenceInput
            :id="`encounter-reward-item-${row.key}`"
            v-model="row.itemAssetId"
            hide-remove
            :campaign-id="campaignId"
            :types="['ITEM']"
            icon="nav-gegenstaende"
            :invalid="!!error(`rewards.items.${row.key}.item`)"
            :exclude="form.rewardItems.flatMap((other) => (other.key !== row.key && other.itemAssetId ? [other.itemAssetId] : []))"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('encounters.editor.quantity')"
          name="rewardItems"
          :error="error(`rewards.items.${row.key}.quantity`)"
        >
          <TextInput
            :id="f.id"
            v-model="row.quantity"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
        <IconButton
          icon="aktion-loeschen"
          size="sm"
          class="md:mt-7"
          :label="t('encounters.editor.removeRewardItem', { n: index + 1 })"
          @click="form.rewardItems = form.rewardItems.filter((entry) => entry.key !== row.key)"
        />
      </div>
      <BaseButton
        icon="aktion-hinzufuegen"
        size="sm"
        class="self-start"
        @click="addItem"
      >
        {{ t("encounters.editor.addRewardItem") }}
      </BaseButton>
    </fieldset>

    <FormField
      v-slot="f"
      :label="t('encounters.editor.rewardOther')"
      name="rewardOther"
      :hint="t('encounters.editor.rewardOtherHint')"
      :error="error('rewards.other')"
    >
      <TextArea
        :id="f.id"
        v-model="form.rewardOther"
        :rows="2"
        :invalid="f.invalid"
        :aria-describedby="f.describedby"
      />
    </FormField>

    <fieldset class="flex min-w-0 flex-col gap-3">
      <legend class="text-sm font-semibold text-ink">
        {{ t("encounters.editor.reputation") }}
      </legend>
      <p class="meta">
        {{ t("encounters.editor.reputationHint") }}
      </p>
      <InfoNote
        v-if="!reputationOn"
        tone="warn"
      >
        {{ t("encounters.editor.reputationOff") }}
      </InfoNote>
      <p
        v-if="error('rewards.reputation')"
        class="text-danger"
        role="alert"
      >
        {{ error("rewards.reputation") }}
      </p>
      <div
        v-for="(row, index) in form.reputation"
        :key="row.key"
        class="card-sunk flex flex-col gap-3 p-3"
      >
        <div class="flex items-start gap-3">
          <FormField
            :label="t('encounters.editor.reputationSubject')"
            name="reputation"
            required
            :error="error(`rewards.reputation.${row.key}.subject`)"
            class="min-w-0 flex-1"
          >
            <ContentReferenceInput
              :id="`encounter-reputation-${row.key}`"
              v-model="row.subjectAssetId"
              hide-remove
              :campaign-id="campaignId"
              :types="['FACTION', 'NPC', 'LOCATION']"
              icon="ui-scale"
              :invalid="!!error(`rewards.reputation.${row.key}.subject`)"
              :exclude="form.reputation.flatMap((other) => (other.key !== row.key && other.subjectAssetId ? [other.subjectAssetId] : []))"
            />
          </FormField>
          <IconButton
            icon="aktion-loeschen"
            size="sm"
            class="mt-7"
            :label="t('encounters.editor.removeReputation', { n: index + 1 })"
            @click="form.reputation = form.reputation.filter((entry) => entry.key !== row.key)"
          />
        </div>
        <p
          v-if="reputationOn && withoutAccount(row.subjectAssetId)"
          class="meta"
        >
          {{ t("encounters.editor.noAccount") }}
        </p>
        <div class="grid gap-4 md:grid-cols-2">
          <FormField
            v-slot="f"
            :label="t('encounters.editor.onVictory')"
            name="reputation"
            :hint="t('encounters.editor.pointsHint')"
            :error="error(`rewards.reputation.${row.key}.victory`)"
          >
            <TextInput
              :id="f.id"
              v-model="row.victory"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
            />
          </FormField>
          <FormField
            v-slot="f"
            :label="t('encounters.editor.onDefeat')"
            name="reputation"
            :hint="t('encounters.editor.pointsHint')"
            :error="error(`rewards.reputation.${row.key}.defeat`)"
          >
            <TextInput
              :id="f.id"
              v-model="row.defeat"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
            />
          </FormField>
        </div>
      </div>
      <BaseButton
        icon="aktion-hinzufuegen"
        size="sm"
        class="self-start"
        @click="addReputation"
      >
        {{ t("encounters.editor.addReputation") }}
      </BaseButton>
    </fieldset>
  </div>
</template>
