<script setup lang="ts">
/**
 * The fields of an item, one part per section of the editor: `basics` (name, category, status,
 * release, price, weight), `properties` (the values of the chosen category, then under its own
 * heading magic: rarity, attunement, bonus, charges) and `text` (description, GM notes). Fields of another category or of
 * a non-magical item are hidden; the form empties them on saving (`itemEditing.ts`).
 */
import { computed, useId } from "vue";

import CheckBox from "@/components/base/CheckBox.vue";
import FormField from "@/components/base/FormField.vue";
import SegmentedControl from "@/components/base/SegmentedControl.vue";
import SelectInput from "@/components/base/SelectInput.vue";
import TextArea from "@/components/base/TextArea.vue";
import TextInput from "@/components/base/TextInput.vue";
import ToggleSwitch from "@/components/base/ToggleSwitch.vue";
import RichTextEditor from "@/components/editor/RichTextEditor.vue";
import Icon from "@/components/base/Icon.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { useAppI18n } from "@/core/i18n";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { ABILITIES, CURRENCIES, DAMAGE_TYPES, DIE_FACES } from "@/core/rules/vocabulary";
import DistanceInput from "@/modules/campaign-settings/components/DistanceInput.vue";
import LibraryRulesetsField from "@/modules/campaigns/components/LibraryRulesetsField.vue";
import { useLibraryRulesets } from "@/core/campaign/libraryRulesets";

import { bonusOf, type ItemErrors, type ItemForm, magicalOf, rangedOf } from "../itemEditing";
import {
  ARMOR_CATEGORIES,
  ATTUNEMENT_LABEL,
  ATTUNEMENT_REQUIRED,
  CAPACITY_UNITS,
  COMBAT_TYPES,
  DEXTERITY_MODES,
  ITEM_CATEGORIES,
  ITEM_CATEGORY_LOOK,
  ITEM_RARITIES,
  MAGIC_ITEM_TYPES,
  MASTERIES,
  TOOL_CATEGORIES,
  WEAPON_CATEGORIES,
  WEAPON_PROPERTIES,
} from "../model";
import { RECHARGE_TIMINGS, REGAIN_TYPES } from "../itemParts";
import ItemBaseFields from "./ItemBaseFields.vue";

const form = defineModel<ItemForm>("form", { required: true });
const props = defineProps<{
  campaignId: string;
  errors: ItemErrors;
  /** Errors at the fields of recharge and sentience, by path (`recharge.count`). */
  partErrors?: Record<string, string>;
  part: "basics" | "properties" | "text";
  /** The category the stored item has; a different one empties its values on saving. */
  storedCategory: ItemForm["category"] | null;
  /** In the account's library: no release to players, the item names its rulesets instead. */
  library?: boolean;
}>();

const { t } = useAppI18n();
const { inLibrary } = useLibraryRulesets();
/** The yes/no of attunement on the stored mode (`ATTUNEMENT_REQUIRED` or `NONE`). */
const requiresAttunement = computed({
  get: () => form.value.attunementMode === ATTUNEMENT_REQUIRED,
  set: (value: boolean) => (form.value.attunementMode = value ? ATTUNEMENT_REQUIRED : "NONE"),
});
const rules = useRuleLabels();
const headingId = useId();

type Choice = Exclude<{ [K in keyof ItemForm]: ItemForm[K] extends string | null ? K : never }[keyof ItemForm], undefined>;
/** `v-bind` for a select over a field that may be empty (null); the empty choice is "". */
function choice<K extends Choice>(key: K) {
  return {
    modelValue: (form.value[key] ?? "") as string,
    "onUpdate:modelValue": (value: string | undefined) => {
      (form.value as Record<string, unknown>)[key] = value ? value : null;
    },
  };
}

// i18n-dynamic: items.parts.timings.*, items.parts.regains.*, items.parts.personality, items.parts.purpose, items.parts.conflict
// i18n-dynamic: items.categories.*, common.rules.currencies.*, items.weaponCategories.*, items.combatTypes.*, common.rules.damageTypes.*, items.weaponProperties.*, items.masteries.*, items.armorCategories.*, items.dexterityModes.*, items.toolCategories.*, common.rules.abilities.*, items.capacityUnits.*, items.magicItemTypes.*, items.rarities.*, items.editor.damageModes.*
const options = <V extends string>(values: readonly V[], prefix: string) =>
  values.map((value) => ({ value, label: t(`${prefix}.${value}` as never) }));

const categoryOptions = computed(() => options(ITEM_CATEGORIES, "items.categories"));
const currencyOptions = computed(() => options(CURRENCIES, "common.rules.currencies"));
const statusOptions = computed(() => [
  { value: "ACTIVE" as const, label: t("common.status.ACTIVE") },
  { value: "DRAFT" as const, label: t("common.status.DRAFT") },
]);
const damageModeOptions = computed(() => options(["DICE", "FIXED", "NONE"] as const, "items.editor.damageModes"));
const dieOptions = computed(() => DIE_FACES.map((faces) => ({ value: String(faces), label: rules.dice("", faces) })));

const magical = computed(() => magicalOf(form.value));
const charged = computed(() => form.value.chargesMaximum.trim() !== "");
const partError = (path: string) => props.partErrors?.[path] ?? "";
const SCORE_ABILITY = { intelligence: "int", wisdom: "wis", charisma: "cha" } as const;
const withBonus = computed(() => bonusOf(form.value));
const versatile = computed(() => form.value.weaponProperties.includes("VERSATILE"));

function toggleProperty(property: ItemForm["weaponProperties"][number], on: boolean): void {
  const properties = form.value.weaponProperties.filter((value) => value !== property);
  form.value.weaponProperties = on ? [...properties, property] : properties;
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <!-- Basics -->
    <template v-if="part === 'basics'">
      <FormField
        v-slot="f"
        :label="t('items.editor.name')"
        name="name"
        required
        :error="errors.name"
      >
        <TextInput
          :id="f.id"
          v-model="form.name"
          :placeholder="t('items.editor.namePlaceholder')"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
          :aria-required="f.required || undefined"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('items.editor.summary')"
        name="summary"
        :hint="t('items.editor.summaryHint')"
        :error="errors.summary"
      >
        <TextInput
          :id="f.id"
          v-model="form.summary"
          :invalid="f.invalid"
          :aria-describedby="f.describedby"
        />
      </FormField>
      <div class="grid gap-4 md:grid-cols-2">
        <FormField
          v-slot="f"
          :label="t('items.editor.category')"
          name="category"
          :hint="storedCategory && storedCategory !== form.category ? t('items.editor.categoryChange') : undefined"
        >
          <SelectInput
            :id="f.id"
            v-model="form.category"
            :options="categoryOptions"
            :icon="ITEM_CATEGORY_LOOK[form.category].icon"
            :aria-describedby="f.describedby"
          />
        </FormField>
        <FormField
          :label="t('items.editor.status')"
          name="status"
          :hint="inLibrary() ? t('campaigns.library.statusHint') : t('items.editor.statusHint')"
        >
          <SegmentedControl
            v-model="form.status"
            :options="statusOptions"
            :label="t('items.editor.status')"
          />
        </FormField>
      </div>
      <LibraryRulesetsField
        v-if="library"
        v-model="form.rulesetIds"
      />
      <ToggleSwitch
        v-else
        v-model="form.releasedToPlayers"
        :label="t('items.editor.release')"
        :description="t('items.editor.releaseHint')"
      />
      <div class="grid gap-4 md:grid-cols-3">
        <FormField
          v-slot="f"
          :label="t('items.editor.cost')"
          name="costAmount"
          :error="errors.costAmount"
        >
          <TextInput
            :id="f.id"
            v-model="form.costAmount"
            inputmode="numeric"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('items.editor.currency')"
          name="costCurrency"
        >
          <SelectInput
            :id="f.id"
            v-model="form.costCurrency"
            :options="currencyOptions"
          />
        </FormField>
        <FormField
          v-slot="f"
          :label="t('items.editor.weight')"
          name="weight"
          :error="errors.weight"
        >
          <TextInput
            :id="f.id"
            v-model="form.weight"
            inputmode="decimal"
            :suffix="t('items.editor.weightUnit')"
            :invalid="f.invalid"
            :aria-describedby="f.describedby"
          />
        </FormField>
      </div>
      <ToggleSwitch
        v-model="form.isStackable"
        :label="t('items.editor.stackable')"
        :description="t('items.editor.stackableHint')"
      />
      <ToggleSwitch
        v-model="form.consumedOnUse"
        :label="t('items.editor.consumed')"
      />
    </template>

    <!-- Properties: the values of the chosen category, then magic -->
    <template v-else-if="part === 'properties'">
      <section
        class="flex flex-col gap-4"
        :aria-labelledby="`${headingId}-category`"
      >
        <h3
          :id="`${headingId}-category`"
          class="editor-subheading"
        >
          <Icon
            :name="ITEM_CATEGORY_LOOK[form.category].icon"
            :size="20"
          />
          {{ t(`items.categories.${form.category}`) }}
        </h3>
        <template v-if="form.category === 'WEAPON'">
          <div class="grid gap-4 md:grid-cols-2">
            <FormField
              v-slot="f"
              :label="t('items.editor.weaponCategory')"
              name="weaponCategory"
              required
              :error="errors.weaponCategory"
            >
              <SelectInput
                :id="f.id"
                v-bind="choice('weaponCategory')"
                :options="options(WEAPON_CATEGORIES, 'items.weaponCategories')"
                :placeholder="t('items.editor.choose')"
                :invalid="f.invalid"
                :aria-describedby="f.describedby"
                :aria-required="true"
              />
            </FormField>
            <FormField
              v-slot="f"
              :label="t('items.editor.combatType')"
              name="weaponCombatType"
              required
              :error="errors.weaponCombatType"
            >
              <SelectInput
                :id="f.id"
                v-bind="choice('weaponCombatType')"
                :options="options(COMBAT_TYPES, 'items.combatTypes')"
                :placeholder="t('items.editor.choose')"
                :invalid="f.invalid"
                :aria-describedby="f.describedby"
                :aria-required="true"
              />
            </FormField>
          </div>
          <FormField
            :label="t('items.editor.damageMode')"
            name="damageMode"
          >
            <SegmentedControl
              v-model="form.damageMode"
              :options="damageModeOptions"
              :label="t('items.editor.damageMode')"
            />
          </FormField>
          <div
            v-if="form.damageMode !== 'NONE'"
            class="grid gap-4 md:grid-cols-3"
          >
            <template v-if="form.damageMode === 'DICE'">
              <FormField
                v-slot="f"
                :label="t('items.editor.diceCount')"
                name="damageDiceCount"
                required
                :error="errors.damageDiceCount"
              >
                <TextInput
                  :id="f.id"
                  v-model="form.damageDiceCount"
                  inputmode="numeric"
                  :invalid="f.invalid"
                  :aria-describedby="f.describedby"
                />
              </FormField>
              <FormField
                v-slot="f"
                :label="t('items.editor.diceFaces')"
                name="damageDiceFaces"
                required
                :error="errors.damageDiceFaces"
              >
                <SelectInput
                  :id="f.id"
                  v-model="form.damageDiceFaces"
                  :options="dieOptions"
                  :placeholder="t('items.editor.choose')"
                  :invalid="f.invalid"
                  :aria-describedby="f.describedby"
                />
              </FormField>
            </template>
            <FormField
              v-else
              v-slot="f"
              :label="t('items.editor.damageFixed')"
              name="damageFixed"
              required
              :error="errors.damageFixed"
            >
              <TextInput
                :id="f.id"
                v-model="form.damageFixed"
                inputmode="numeric"
                :invalid="f.invalid"
                :aria-describedby="f.describedby"
              />
            </FormField>
            <FormField
              v-slot="f"
              :label="t('items.editor.damageType')"
              name="damageType"
              required
              :error="errors.damageType"
            >
              <SelectInput
                :id="f.id"
                v-bind="choice('damageType')"
                :options="options(DAMAGE_TYPES, 'common.rules.damageTypes')"
                :placeholder="t('items.editor.choose')"
                :invalid="f.invalid"
                :aria-describedby="f.describedby"
              />
            </FormField>
          </div>
          <InfoNote
            v-else-if="errors.damageDiceCount"
            tone="danger"
          >
            {{ errors.damageDiceCount }}
          </InfoNote>
          <FormField
            :label="t('items.editor.properties')"
            name="weaponProperties"
            :error="errors.weaponProperties"
          >
            <div class="grid gap-1 sm:grid-cols-2">
              <CheckBox
                v-for="property in WEAPON_PROPERTIES"
                :key="property"
                :model-value="form.weaponProperties.includes(property)"
                :label="t(`items.weaponProperties.${property}`)"
                @update:model-value="toggleProperty(property, $event)"
              />
            </div>
          </FormField>
          <FormField
            v-if="versatile"
            v-slot="f"
            :label="t('items.editor.versatileDice')"
            name="versatileDiceFaces"
            required
            :error="errors.versatileDiceFaces"
          >
            <SelectInput
              :id="f.id"
              v-model="form.versatileDiceFaces"
              :options="dieOptions"
              :placeholder="t('items.editor.choose')"
              :invalid="f.invalid"
              :aria-describedby="f.describedby"
            />
          </FormField>
          <div
            v-if="rangedOf(form)"
            class="grid gap-4 md:grid-cols-2"
          >
            <FormField
              v-slot="f"
              :label="t('items.editor.range')"
              name="rangeNormal"
              required
              :error="errors.rangeNormal"
            >
              <DistanceInput
                :id="f.id"
                v-model="form.rangeNormal"
                :invalid="f.invalid"
                :aria-describedby="f.describedby"
              />
            </FormField>
            <FormField
              v-slot="f"
              :label="t('items.editor.rangeLong')"
              name="rangeLong"
              required
              :error="errors.rangeLong"
            >
              <DistanceInput
                :id="f.id"
                v-model="form.rangeLong"
                :invalid="f.invalid"
                :aria-describedby="f.describedby"
              />
            </FormField>
          </div>
          <FormField
            v-slot="f"
            :label="t('items.editor.mastery')"
            name="masteryProperty"
          >
            <SelectInput
              :id="f.id"
              v-bind="choice('masteryProperty')"
              :options="[{ value: '', label: t('items.editor.noMastery') }, ...options(MASTERIES, 'items.masteries')]"
            />
          </FormField>
        </template>

        <template v-else-if="form.category === 'ARMOR' || form.category === 'SHIELD'">
          <div class="grid gap-4 md:grid-cols-2">
            <FormField
              v-if="form.category === 'ARMOR'"
              v-slot="f"
              :label="t('items.editor.armorCategory')"
              name="armorCategory"
              required
              :error="errors.armorCategory"
            >
              <SelectInput
                :id="f.id"
                v-bind="choice('armorCategory')"
                :options="options(ARMOR_CATEGORIES, 'items.armorCategories')"
                :placeholder="t('items.editor.choose')"
                :invalid="f.invalid"
                :aria-describedby="f.describedby"
              />
            </FormField>
            <FormField
              v-slot="f"
              :label="form.category === 'SHIELD' ? t('items.editor.shieldBonus') : t('items.editor.armorClass')"
              name="baseArmorClass"
              required
              :error="errors.baseArmorClass"
            >
              <TextInput
                :id="f.id"
                v-model="form.baseArmorClass"
                inputmode="numeric"
                :invalid="f.invalid"
                :aria-describedby="f.describedby"
              />
            </FormField>
          </div>
          <template v-if="form.category === 'ARMOR'">
            <div class="grid gap-4 md:grid-cols-2">
              <FormField
                v-slot="f"
                :label="t('items.editor.dexterityMode')"
                name="dexterityMode"
                required
                :error="errors.dexterityMode"
              >
                <SelectInput
                  :id="f.id"
                  v-bind="choice('dexterityMode')"
                  :options="options(DEXTERITY_MODES, 'items.dexterityModes')"
                  :placeholder="t('items.editor.choose')"
                  :invalid="f.invalid"
                  :aria-describedby="f.describedby"
                />
              </FormField>
              <FormField
                v-if="form.dexterityMode === 'CAPPED'"
                v-slot="f"
                :label="t('items.editor.dexterityCap')"
                name="dexterityCap"
                required
                :error="errors.dexterityCap"
              >
                <TextInput
                  :id="f.id"
                  v-model="form.dexterityCap"
                  inputmode="numeric"
                  :invalid="f.invalid"
                  :aria-describedby="f.describedby"
                />
              </FormField>
            </div>
            <FormField
              v-slot="f"
              :label="t('items.editor.strength')"
              name="strengthRequirement"
              :error="errors.strengthRequirement"
            >
              <TextInput
                :id="f.id"
                v-model="form.strengthRequirement"
                inputmode="numeric"
                :invalid="f.invalid"
                :aria-describedby="f.describedby"
              />
            </FormField>
            <ToggleSwitch
              v-model="form.stealthDisadvantage"
              :label="t('items.editor.stealth')"
            />
          </template>
        </template>

        <template v-else-if="form.category === 'TOOL'">
          <div class="grid gap-4 md:grid-cols-2">
            <FormField
              v-slot="f"
              :label="t('items.editor.toolCategory')"
              name="toolCategory"
              required
              :error="errors.toolCategory"
            >
              <SelectInput
                :id="f.id"
                v-bind="choice('toolCategory')"
                :options="options(TOOL_CATEGORIES, 'items.toolCategories')"
                :placeholder="t('items.editor.choose')"
                :invalid="f.invalid"
                :aria-describedby="f.describedby"
              />
            </FormField>
            <FormField
              v-slot="f"
              :label="t('items.editor.toolAbility')"
              name="toolAbility"
            >
              <SelectInput
                :id="f.id"
                v-bind="choice('toolAbility')"
                :options="[{ value: '', label: t('items.editor.noAbility') }, ...options(ABILITIES, 'common.rules.abilities')]"
              />
            </FormField>
          </div>
          <FormField
            v-slot="f"
            :label="t('items.editor.toolUses')"
            name="toolUses"
            :hint="t('items.editor.toolUsesHint')"
          >
            <TextArea
              :id="f.id"
              v-model="form.toolUses"
              :rows="3"
              :aria-describedby="f.describedby"
            />
          </FormField>
        </template>

        <template v-else-if="form.category === 'CONTAINER'">
          <div class="grid gap-4 md:grid-cols-3">
            <FormField
              v-slot="f"
              :label="t('items.editor.capacity')"
              name="capacityValue"
              :error="errors.capacityValue"
            >
              <TextInput
                :id="f.id"
                v-model="form.capacityValue"
                inputmode="decimal"
                :invalid="f.invalid"
                :aria-describedby="f.describedby"
              />
            </FormField>
            <FormField
              v-slot="f"
              :label="t('items.editor.capacityUnit')"
              name="capacityUnit"
              :error="errors.capacityUnit"
            >
              <SelectInput
                :id="f.id"
                v-bind="choice('capacityUnit')"
                :options="options(CAPACITY_UNITS, 'items.capacityUnits')"
                :placeholder="t('items.editor.choose')"
                :invalid="f.invalid"
                :aria-describedby="f.describedby"
              />
            </FormField>
            <FormField
              v-slot="f"
              :label="t('items.editor.capacityWeight')"
              name="capacityWeight"
              :error="errors.capacityWeight"
            >
              <TextInput
                :id="f.id"
                v-model="form.capacityWeight"
                inputmode="decimal"
                :suffix="t('items.editor.weightUnit')"
                :invalid="f.invalid"
                :aria-describedby="f.describedby"
              />
            </FormField>
          </div>
        </template>

        <p
          v-else
          class="text-ink-2"
        >
          {{ t("items.editor.noCategoryValues") }}
        </p>
      </section>

      <!-- Magic -->
      <section
        class="flex flex-col gap-4 border-t border-line pt-5"
        :aria-labelledby="`${headingId}-magic`"
      >
        <h3
          :id="`${headingId}-magic`"
          class="editor-subheading"
        >
          <Icon
            name="ui-sparkle"
            :size="20"
          />
          {{ t("items.editor.sections.magic") }}
        </h3>
        <InfoNote v-if="form.category === 'MAGIC_ITEM'">
          {{ t("items.editor.magicItemAlways") }}
        </InfoNote>
        <ToggleSwitch
          v-else
          v-model="form.isMagical"
          :label="t('items.editor.magical')"
          :description="t('items.editor.magicalHint')"
        />
        <template v-if="magical">
          <div class="grid gap-4 md:grid-cols-2">
            <FormField
              v-slot="f"
              :label="t('items.editor.magicItemType')"
              name="magicItemType"
              required
              :error="errors.magicItemType"
            >
              <SelectInput
                :id="f.id"
                v-bind="choice('magicItemType')"
                :options="options(MAGIC_ITEM_TYPES, 'items.magicItemTypes')"
                :placeholder="t('items.editor.choose')"
                :invalid="f.invalid"
                :aria-describedby="f.describedby"
              />
            </FormField>
            <FormField
              v-slot="f"
              :label="t('items.editor.rarity')"
              name="rarity"
              required
              :error="errors.rarity"
            >
              <SelectInput
                :id="f.id"
                v-bind="choice('rarity')"
                :options="options(ITEM_RARITIES, 'items.rarities')"
                :placeholder="t('items.editor.choose')"
                :invalid="f.invalid"
                :aria-describedby="f.describedby"
              />
            </FormField>
          </div>
          <div class="grid gap-4 md:grid-cols-2">
            <FormField
              v-if="withBonus"
              v-slot="f"
              :label="t('items.editor.magicBonus')"
              name="magicBonus"
              :hint="t('items.editor.magicBonusHint')"
              :error="errors.magicBonus"
            >
              <TextInput
                :id="f.id"
                v-model="form.magicBonus"
                inputmode="numeric"
                :invalid="f.invalid"
                :aria-describedby="f.describedby"
              />
            </FormField>
            <FormField
              v-slot="f"
              :label="t('items.editor.charges')"
              name="chargesMaximum"
              :hint="t('items.editor.chargesHint')"
              :error="errors.chargesMaximum"
            >
              <TextInput
                :id="f.id"
                v-model="form.chargesMaximum"
                inputmode="numeric"
                :invalid="f.invalid"
                :aria-describedby="f.describedby"
              />
            </FormField>
          </div>
          <FormField
            name="attunementMode"
            :error="errors.attunementMode"
          >
            <ToggleSwitch
              v-model="requiresAttunement"
              :label="t(ATTUNEMENT_LABEL)"
              :description="t('items.editor.attunementHint')"
            />
          </FormField>
          <FormField
            v-if="form.attunementMode !== 'NONE'"
            v-slot="f"
            :label="t('items.editor.attunementPrerequisite')"
            name="attunementPrerequisite"
            :hint="t('items.editor.attunementPrerequisiteHint')"
          >
            <TextInput
              :id="f.id"
              v-model="form.attunementPrerequisite"
              :aria-describedby="f.describedby"
            />
          </FormField>
          <ItemBaseFields
            v-if="form.category === 'MAGIC_ITEM'"
            v-model="form.baseItem"
            :campaign-id="campaignId"
            :error="errors.baseItem"
          />
          <!-- Recharge of the charges -->
          <div class="flex flex-col gap-4 border-t border-line pt-4">
            <ToggleSwitch
              v-model="form.recharge.enabled"
              :label="t('items.parts.rechargeToggle')"
              :description="charged ? t('items.parts.rechargeHint') : t('items.parts.rechargeNeedsCharges')"
              :disabled="!charged"
            />
            <template v-if="charged && form.recharge.enabled">
              <div class="grid gap-4 md:grid-cols-2">
                <FormField
                  v-slot="f"
                  :label="t('items.parts.timing')"
                >
                  <SelectInput
                    :id="f.id"
                    v-model="form.recharge.timing"
                    :options="options(RECHARGE_TIMINGS, 'items.parts.timings')"
                  />
                </FormField>
                <FormField :label="t('items.parts.regain')">
                  <SegmentedControl
                    v-model="form.recharge.regain"
                    :options="options(REGAIN_TYPES, 'items.parts.regains')"
                    :label="t('items.parts.regain')"
                  />
                </FormField>
              </div>
              <div
                v-if="form.recharge.regain === 'DICE'"
                class="grid gap-4 md:grid-cols-3"
              >
                <FormField
                  v-slot="f"
                  :label="t('items.editor.diceCount')"
                  required
                  :error="partError('recharge.count')"
                >
                  <TextInput
                    :id="f.id"
                    v-model="form.recharge.count"
                    inputmode="numeric"
                    :invalid="f.invalid"
                    :aria-describedby="f.describedby"
                  />
                </FormField>
                <FormField
                  v-slot="f"
                  :label="t('items.editor.diceFaces')"
                  required
                  :error="partError('recharge.faces')"
                >
                  <SelectInput
                    :id="f.id"
                    v-model="form.recharge.faces"
                    :options="dieOptions"
                    :placeholder="t('items.editor.choose')"
                    :invalid="f.invalid"
                    :aria-describedby="f.describedby"
                  />
                </FormField>
                <FormField
                  v-slot="f"
                  :label="t('items.parts.bonus')"
                  :error="partError('recharge.bonus')"
                >
                  <TextInput
                    :id="f.id"
                    v-model="form.recharge.bonus"
                    inputmode="numeric"
                    :invalid="f.invalid"
                    :aria-describedby="f.describedby"
                  />
                </FormField>
              </div>
              <FormField
                v-else-if="form.recharge.regain === 'FIXED'"
                v-slot="f"
                :label="t('items.parts.rechargeAmount')"
                required
                :error="partError('recharge.amount')"
                class="md:max-w-60"
              >
                <TextInput
                  :id="f.id"
                  v-model="form.recharge.amount"
                  inputmode="numeric"
                  :invalid="f.invalid"
                  :aria-describedby="f.describedby"
                />
              </FormField>
              <FormField
                v-slot="f"
                :label="t('items.parts.note')"
                :hint="t('items.parts.noteHint')"
                :error="partError('recharge.note')"
              >
                <TextInput
                  :id="f.id"
                  v-model="form.recharge.note"
                  :invalid="f.invalid"
                  :aria-describedby="f.describedby"
                />
              </FormField>
            </template>
          </div>

          <!-- A sentient item's mind -->
          <div class="flex flex-col gap-4 border-t border-line pt-4">
            <ToggleSwitch
              v-model="form.sentience.enabled"
              :label="t('items.parts.sentienceToggle')"
              :description="t('items.parts.sentienceHint')"
            />
            <template v-if="form.sentience.enabled">
              <div class="grid grid-cols-3 gap-4">
                <FormField
                  v-for="score in (['intelligence', 'wisdom', 'charisma'] as const)"
                  :key="score"
                  v-slot="f"
                  :label="t(`common.rules.abilities.${SCORE_ABILITY[score]}`)"
                  required
                  :error="partError(`sentience.${score}`)"
                >
                  <TextInput
                    :id="f.id"
                    v-model="form.sentience[score]"
                    inputmode="numeric"
                    :invalid="f.invalid"
                    :aria-describedby="f.describedby"
                  />
                </FormField>
              </div>
              <div class="grid gap-4 md:grid-cols-2">
                <FormField
                  v-slot="f"
                  :label="t('items.parts.alignment')"
                  :error="partError('sentience.alignment')"
                >
                  <TextInput
                    :id="f.id"
                    v-model="form.sentience.alignment"
                    :invalid="f.invalid"
                    :aria-describedby="f.describedby"
                  />
                </FormField>
                <FormField
                  v-slot="f"
                  :label="t('items.parts.communication')"
                  required
                  :error="partError('sentience.communication')"
                >
                  <TextInput
                    :id="f.id"
                    v-model="form.sentience.communication"
                    :placeholder="t('items.parts.communicationPlaceholder')"
                    :invalid="f.invalid"
                    :aria-describedby="f.describedby"
                  />
                </FormField>
              </div>
              <FormField
                v-slot="f"
                :label="t('items.parts.sensesField')"
                required
                :error="partError('sentience.senses')"
              >
                <TextInput
                  :id="f.id"
                  v-model="form.sentience.senses"
                  :placeholder="t('items.parts.sensesPlaceholder')"
                  :invalid="f.invalid"
                  :aria-describedby="f.describedby"
                />
              </FormField>
              <FormField
                v-for="field in (['personality', 'purpose', 'conflict'] as const)"
                :key="field"
                v-slot="f"
                :label="t(`items.parts.${field}`)"
                :error="partError(`sentience.${field}`)"
              >
                <TextArea
                  :id="f.id"
                  v-model="form.sentience[field]"
                  :rows="2"
                  :aria-describedby="f.describedby"
                />
              </FormField>
            </template>
          </div>
        </template>
        <p
          v-else
          class="card-sunk p-4 text-ink-2"
        >
          {{ t("items.editor.notMagical") }}
        </p>
      </section>
    </template>

    <!-- Description -->
    <template v-else>
      <FormField
        v-slot="f"
        :label="t('items.editor.description')"
        name="description"
        :hint="t('items.editor.descriptionHint')"
      >
        <RichTextEditor
          :id="f.id"
          v-model="form.description"
        />
      </FormField>
      <FormField
        v-slot="f"
        :label="t('items.editor.gmNotes')"
        name="gmNotes"
        :hint="t('items.editor.gmNotesHint')"
      >
        <RichTextEditor
          :id="f.id"
          v-model="form.gmNotes"
        />
      </FormField>
    </template>
  </div>
</template>

<style scoped>
/* Sub-heads of the properties section: the category's values, then magic. */
.editor-subheading {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-family: var(--font-heading);
  font-size: 1.125rem;
  font-weight: 700;
  color: var(--color-brand);
}
</style>
