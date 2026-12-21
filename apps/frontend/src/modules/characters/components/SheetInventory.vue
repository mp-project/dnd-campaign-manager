<script setup lang="ts">
/**
 * What the character carries: the coin purse (changed in the value editor, live state like hit
 * points), the carried weight against the capacity, and every item with its quantity, weight,
 * charges and whether it is equipped or attuned. What is at hand (with its place: belt, quiver) and what is worn stand apart, with a button at each row to put it on or off; the menu uses
 * charges, changes the quantity or name, gives the item to another character and drops it. Items
 * the player doesn't know yet show as unknown until the game master identifies them for them.
 * A magic weapon or armor whose base is open ("Weapon +1") names what the piece is made of, chosen
 * when it is added or later. New items come from the compendium (players: what is released to them).
 */
import { useWeight } from "@/modules/campaign-settings/weight";
import BaseItemInput from "@/modules/items/components/BaseItemInput.vue";
import ContentPicture from "@/modules/media/components/ContentPicture.vue";
import type { ItemCategory } from "@/modules/items/api";
import { ITEM_CATEGORY_LOOK, ITEM_MAX_QUANTITY } from "@/modules/items/model";
import { itemByAssetQuery } from "@/modules/items/queries";
import { useQuery } from "@tanstack/vue-query";
import { computed, ref, toRef, watch } from "vue";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import DropdownMenu, { type DropdownItem } from "@/components/base/DropdownMenu.vue";
import FormField from "@/components/base/FormField.vue";
import NumberStepper from "@/components/base/NumberStepper.vue";
import EmptyState from "@/components/page/EmptyState.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useFormat } from "@/core/i18n/format";
import { useAppI18n } from "@/core/i18n";
import { CURRENCIES } from "@/core/rules/vocabulary";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { useToast } from "@/core/ui/toast";
import { editValues } from "@/core/ui/valueEditor";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";

import { useCharacterPortraits } from "../portraits";
import SheetHeading from "./SheetHeading.vue";
import type { FullCharacter, InventoryCommand, InventoryEntry } from "../api";
import { rowWeight, type useCharacterInventory } from "../inventoryEditing";
import { charactersQuery } from "../queries";
import type { useCharacterState } from "../stateEditing";

const props = defineProps<{
  campaignId: string;
  character: FullCharacter;
  inventory: ReturnType<typeof useCharacterInventory>;
  editing: ReturnType<typeof useCharacterState>;
}>();

/** Longest place an item is at hand at, as the API takes it. */
const PLACE_MAX = 60;

const { t } = useAppI18n();
const format = useFormat();
const rules = useRuleLabels();
const toast = useToast();

const canChange = computed(() => props.inventory.canChange.value);
const busy = computed(() => props.inventory.busy.value);
const carrying = computed(() => props.character.computed.carrying);
const coins = computed(() => props.character.state.coins);

const others = useCampaignQuery(
  () => props.campaignId,
  (id) => charactersQuery(id, false),
);
/** Characters an item can be given to: the campaign's other active characters. */
const receivers = computed(() =>
  (others.data.value ?? []).filter((row) => row.id !== props.character.id).map((row) => ({ value: row.id, label: row.name })),
);

/** What is at hand first (a worn item stays with the worn ones and only names its place), then what is worn, the rest in the pack. */
const parts = computed(() =>
  [
    { id: "quick", title: t("characters.inventory.quick"), entries: props.character.inventory.filter((entry) => entry.quickAccess !== null && !entry.equipped) },
    { id: "equipped", title: t("characters.inventory.worn"), entries: props.character.inventory.filter((entry) => entry.equipped) },
    { id: "pack", title: t("characters.inventory.pack"), entries: props.character.inventory.filter((entry) => !entry.equipped && entry.quickAccess === null) },
  ].filter((part) => part.entries.length),
);
const nameOf = (entry: InventoryEntry) => entry.customName ?? entry.name ?? t("characters.inventory.unknownItem");
const { format: weightText } = useWeight();
// i18n-dynamic: items.categories.*
const COINS: Record<(typeof CURRENCIES)[number], string> = { CP: "var(--color-coin-copper)", SP: "var(--color-coin-silver)", EP: "var(--color-coin-electrum)", GP: "var(--color-coin-gold)", PP: "var(--color-coin-platinum)" };
const coverOf = useCharacterPortraits(
  toRef(props, "campaignId"),
  computed(() => props.character.inventory.flatMap((entry) => (entry.itemAssetId ? [entry.itemAssetId] : []))),
);
const iconOf = (entry: InventoryEntry) =>
  (entry.identified ? ITEM_CATEGORY_LOOK[entry.category as ItemCategory]?.icon : undefined) ?? "orig-gegenstand-truhe";
const categoryOf = (entry: InventoryEntry) => (entry.identified ? t(`items.categories.${entry.category}` as never) : null);

async function attempt(work: () => Promise<unknown>): Promise<void> {
  try {
    await work();
  } catch (error) {
    toast.show(t(errorMessageKey(error)), { tone: "danger" });
  }
}

const send = (entry: InventoryEntry, command: InventoryCommand) => props.inventory.change(entry, command);

function equip(entry: InventoryEntry, equipped: boolean): void {
  void attempt(() => send(entry, { action: "EQUIP", equipped, expectedVersion: entry.version }));
}

function menu(entry: InventoryEntry): DropdownItem[] {
  if (!canChange.value) return [];
  const version = entry.version;
  const items: DropdownItem[] = [];
  items.push({
    label: entry.quickAccess === null ? t("characters.inventory.keepAtHand") : t("characters.inventory.changePlace"),
    icon: "aktion-bearbeiten",
    action: (anchor) =>
      editValues(anchor, {
        title: t("characters.inventory.quick"),
        hint: t("characters.inventory.placeHint"),
        fields: [
          {
            key: "place",
            label: t("characters.inventory.place"),
            type: "text",
            value: entry.quickAccess ?? t("characters.inventory.placeDefault"),
            validate: (value) => (String(value).trim().length > PLACE_MAX ? t("characters.inventory.placeTooLong", { max: PLACE_MAX }) : ""),
          },
        ],
        onSave: (values) =>
          send(entry, {
            action: "QUICK_ACCESS",
            place: String(values.place).trim() || t("characters.inventory.placeDefault"),
            expectedVersion: version,
          }),
      }),
  });
  if (entry.quickAccess !== null) {
    items.push({
      label: t("characters.inventory.putAway"),
      icon: "orig-truhe",
      action: () => void attempt(() => send(entry, { action: "QUICK_ACCESS", place: null, expectedVersion: version })),
    });
  }
  if (entry.attunementRequired) {
    items.push({
      label: entry.attuned ? t("characters.inventory.endAttunement") : t("characters.inventory.attune"),
      icon: "orig-stern",
      action: () => void attempt(() => send(entry, { action: "ATTUNE", attuned: !entry.attuned, expectedVersion: version })),
    });
  }
  if (entry.chargesMaximum !== null) {
    items.push(
      {
        label: t("characters.inventory.useCharge"),
        icon: "orig-stern",
        action: () => void attempt(() => send(entry, { action: "USE_CHARGES", amount: 1, expectedVersion: version })),
      },
      {
        label: t("characters.inventory.setCharges"),
        icon: "aktion-bearbeiten",
        action: (anchor) =>
          editValues(anchor, {
            title: t("characters.inventory.charges"),
            fields: [
              { key: "current", label: t("characters.inventory.charges"), type: "number", value: entry.currentCharges ?? 0, min: 0, max: entry.chargesMaximum ?? 0 },
            ],
            onSave: (values) => send(entry, { action: "SET_CHARGES", current: Number(values.current), expectedVersion: version }),
          }),
      },
    );
  }
  if (entry.stackable) {
    items.push({
      label: t("characters.inventory.changeQuantity"),
      icon: "aktion-bearbeiten",
      action: (anchor) =>
        editValues(anchor, {
          title: t("characters.inventory.quantity"),
          hint: t("characters.inventory.quantityHint"),
          fields: [{ key: "quantity", label: t("characters.inventory.quantity"), type: "number", value: entry.quantity, min: 1, max: ITEM_MAX_QUANTITY }],
          onSave: (values) => {
            const delta = Number(values.quantity) - entry.quantity;
            return delta === 0 ? undefined : send(entry, { action: "QUANTITY", delta, expectedVersion: version });
          },
        }),
    });
  }
  if (entry.choosesBase) {
    items.push({ label: t("characters.inventory.chooseBase"), icon: "aktion-bearbeiten", action: () => openBase(entry) });
  }
  items.push({
    label: t("characters.inventory.rename"),
    icon: "aktion-bearbeiten",
    action: (anchor) =>
      editValues(anchor, {
        title: t("characters.inventory.rename"),
        hint: t("characters.inventory.renameHint"),
        fields: [{ key: "name", label: t("characters.inventory.ownName"), type: "text", value: entry.customName ?? "" }],
        onSave: (values) => send(entry, { action: "RENAME", customName: String(values.name).trim() || null, expectedVersion: version }),
      }),
  });
  if (receivers.value.length) {
    items.push({
      label: t("characters.inventory.give"),
      icon: "orig-gruppe-zwei",
      action: (anchor) =>
        editValues(anchor, {
          title: t("characters.inventory.giveTitle", { name: nameOf(entry) }),
          fields: [
            { key: "to", label: t("characters.inventory.giveTo"), type: "select", value: receivers.value[0]?.value ?? "", options: receivers.value },
            ...(entry.quantity > 1
              ? [{ key: "quantity", label: t("characters.inventory.quantity"), type: "number" as const, value: entry.quantity, min: 1, max: entry.quantity }]
              : []),
          ],
          onSave: async (values) => {
            const quantity = values.quantity === undefined ? undefined : Number(values.quantity);
            await send(entry, {
              action: "GIVE",
              characterId: String(values.to),
              ...(quantity !== undefined && quantity < entry.quantity ? { quantity } : {}),
              expectedVersion: version,
            });
            toast.show(t("characters.inventory.given", { name: nameOf(entry), to: receivers.value.find((row) => row.value === values.to)?.label ?? "" }));
          },
        }),
    });
  }
  if (props.inventory.canIdentify.value && !entry.identified) {
    items.push({
      label: t("characters.inventory.identify"),
      icon: "aktion-ansehen",
      action: () => void attempt(() => send(entry, { action: "IDENTIFY" })),
    });
  }
  items.push({ divider: true }, { label: t("characters.inventory.remove"), icon: "aktion-loeschen", danger: true, action: () => (removing.value = entry) });
  return items;
}

// Dropping an item ----------------------------------------------------------------------------
const removing = ref<InventoryEntry | null>(null);
const removeOpen = computed({
  get: () => removing.value !== null,
  set: (open) => {
    if (!open && !busy.value) removing.value = null;
  },
});
async function confirmRemove(): Promise<void> {
  const entry = removing.value;
  if (!entry) return;
  await attempt(async () => {
    await send(entry, { action: "REMOVE", expectedVersion: entry.version });
    toast.show(t("characters.inventory.removed", { name: nameOf(entry) }));
  });
  removing.value = null;
}

// Adding an item ------------------------------------------------------------------------------
const adding = ref(false);
const addItemId = ref<string | null>(null);
const addBaseId = ref<string | null>(null);
const addQuantity = ref(1);
const addItem = useQuery(
  computed(() => ({ ...itemByAssetQuery(props.campaignId, addItemId.value ?? ""), enabled: addItemId.value !== null })),
);
const addChoosesBase = computed(() => addItemId.value !== null && (addItem.data.value?.choosesBase ?? false));
watch(addItemId, () => (addBaseId.value = null));
const addFailure = ref<string | null>(null);
function openAdd(): void {
  addItemId.value = null;
  addQuantity.value = 1;
  addFailure.value = null;
  adding.value = true;
}
async function confirmAdd(): Promise<void> {
  if (!addItemId.value) {
    addFailure.value = t("characters.inventory.chooseItem");
    return;
  }
  addFailure.value = null;
  try {
    await props.inventory.add(addItemId.value, addQuantity.value, addChoosesBase.value ? addBaseId.value : null);
    adding.value = false;
  } catch (error) {
    addFailure.value = t(errorMessageKey(error));
  }
}

// What a magic weapon or armor is made of -----------------------------------------------------
const baseEntry = ref<InventoryEntry | null>(null);
const baseId = ref<string | null>(null);
const baseFailure = ref("");
const baseOpen = computed({
  get: () => baseEntry.value !== null,
  set: (open) => {
    if (!open && !busy.value) baseEntry.value = null;
  },
});
function openBase(entry: InventoryEntry): void {
  baseId.value = entry.baseItem?.assetId ?? null;
  baseFailure.value = "";
  baseEntry.value = entry;
}
async function confirmBase(): Promise<void> {
  const entry = baseEntry.value;
  if (!entry) return;
  try {
    await send(entry, { action: "BASE", baseItemAssetId: baseId.value, expectedVersion: entry.version });
    baseEntry.value = null;
  } catch (error) {
    baseFailure.value = t(errorMessageKey(error));
  }
}

// The purse -----------------------------------------------------------------------------------
function editCoins(anchor: HTMLElement): void {
  editValues(anchor, {
    title: t("characters.inventory.purse"),
    hint: t("characters.inventory.purseHint"),
    fields: CURRENCIES.map((code) => ({ key: code, label: rules.currency(code), type: "number" as const, value: coins.value[code], min: 0 })),
    onSave: async (values) => {
      const changes = Object.fromEntries(
        CURRENCIES.map((code) => [code, Number(values[code]) - coins.value[code]] as const).filter(([, delta]) => delta !== 0),
      );
      if (Object.keys(changes).length) await props.editing.send({ action: "COINS", changes });
    },
  });
}
</script>

<template>
  <section class="@container flex flex-col gap-5">
    <div class="flex items-center justify-between gap-2">
      <SheetHeading
        class="flex-1"
        icon="orig-truhe"
        :title="t('characters.inventory.items')"
      />
      <BaseButton
        v-if="canChange"
        icon="aktion-hinzufuegen"
        :disabled="busy"
        @click="openAdd"
      >
        {{ t("characters.inventory.add") }}
      </BaseButton>
    </div>

    <EmptyState
      v-if="character.inventory.length === 0"
      compact
      icon="orig-gegenstand-truhe"
      :text="t('characters.inventory.empty')"
    />
    <section
      v-for="part in parts"
      v-else
      :key="part.id"
      :aria-labelledby="`inventory-${part.id}`"
    >
      <h4
        :id="`inventory-${part.id}`"
        class="label border-b border-gold/60 pb-1"
      >
        {{ part.title }}
      </h4>
      <ul
        class="mt-2 grid gap-2"
      >
        <li
          v-for="entry in part.entries"
          :key="entry.id"
          class="card flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5 motion-safe:transition-shadow hover:shadow-soft"
          :class="entry.equipped && 'border-gold'"
        >
          <ContentPicture
            :campaign-id="campaignId"
            :cover="entry.itemAssetId ? coverOf(entry.itemAssetId) : null"
            :size="52"
            :icon="iconOf(entry)"
          />
          <div class="flex min-w-0 flex-1 flex-col gap-1">
            <p class="flex flex-wrap items-baseline gap-x-2">
              <span
                class="font-semibold"
                :class="entry.identified ? '' : 'italic'"
              >{{ nameOf(entry) }}</span>
              <span
                v-if="entry.quantity > 1"
                class="tabular-nums text-ink-2"
              >× {{ format.number(entry.quantity) }}</span>
              <span
                v-if="entry.customName && entry.name"
                class="text-ink-2 text-[0.875rem]"
              >({{ entry.name }})</span>
            </p>
            <p class="flex flex-wrap items-center gap-x-3 gap-y-1 text-ink-2 text-[0.875rem]">
              <Badge
                v-if="entry.quickAccess !== null"
                tone="outline"
              >
                {{ entry.quickAccess }}
              </Badge>
              <span v-if="categoryOf(entry)">{{ categoryOf(entry) }}</span>
              <span v-if="entry.baseItem">{{ entry.baseItem.name }}</span>
              <Badge
                v-else-if="entry.choosesBase"
                tone="outline"
              >
                {{ t("characters.inventory.baseOpen") }}
              </Badge>
              <span v-if="rowWeight(entry) !== null">{{ weightText(rowWeight(entry) ?? 0) }}</span>
              <span v-if="entry.chargesMaximum !== null">
                {{ t("characters.inventory.chargesLeft", { current: entry.currentCharges ?? 0, max: entry.chargesMaximum }) }}
              </span>
              <Badge
                v-if="!entry.identified"
                tone="neutral"
              >
                {{ t("characters.inventory.unidentified") }}
              </Badge>
              <Badge
                v-if="entry.magical"
                tone="gold"
              >
                {{ t("characters.inventory.magical") }}
              </Badge>
              <Badge
                v-if="entry.attunementRequired"
                :tone="entry.attuned ? 'ok' : 'neutral'"
              >
                {{ entry.attuned ? t("characters.inventory.attuned") : t("characters.inventory.notAttuned") }}
              </Badge>
            </p>
          </div>
          <BaseButton
            v-if="canChange"
            size="sm"
            :disabled="busy"
            @click="equip(entry, !entry.equipped)"
          >
            {{ entry.equipped ? t("characters.inventory.unequip") : t("characters.inventory.equip") }}
          </BaseButton>
          <DropdownMenu
            v-if="canChange"
            :items="menu(entry)"
            :label="t('characters.inventory.menu', { name: nameOf(entry) })"
          />
        </li>
      </ul>
    </section>
    <div class="grid gap-3 @xl:grid-cols-[minmax(0,1fr)_auto]">
      <div class="card-sunk flex flex-col gap-2 p-4">
        <div class="flex items-center justify-between gap-2">
          <SheetHeading
            class="flex-1"
            icon="ui-credit-card"
            :title="t('characters.inventory.purse')"
          />
          <BaseButton
            v-if="editing.canChange.value"
            size="sm"
            icon="aktion-bearbeiten"
            :disabled="editing.busy.value"
            @click="editCoins($event.currentTarget as HTMLElement)"
          >
            {{ t("characters.inventory.changeCoins") }}
          </BaseButton>
        </div>
        <dl class="flex flex-wrap gap-x-5 gap-y-2">
          <div
            v-for="code in CURRENCIES"
            :key="code"
            class="flex items-center gap-2"
          >
            <dt
              class="coin flex size-9 items-center justify-center rounded-full text-[0.75rem] font-bold text-navy-950"
              :style="{ '--coin': COINS[code] }"
            >
              {{ rules.currency(code) }}
            </dt>
            <dd class="text-[1.125rem] font-semibold tabular-nums">
              {{ format.number(coins[code]) }}
            </dd>
          </div>
        </dl>
      </div>
      <div class="card-sunk flex flex-col gap-1 p-4">
        <SheetHeading
          icon="ui-scale"
          :title="t('characters.inventory.carrying')"
        />
        <span
          class="mt-1 block h-2.5 overflow-hidden rounded-full border border-gold bg-parchment-card"
          aria-hidden="true"
        >
          <span
            class="block h-full rounded-full motion-safe:transition-[width]"
            :class="carrying.weight > carrying.capacity ? 'bg-danger' : 'bg-gold'"
            :style="{ width: `${carrying.capacity ? Math.min(100, (carrying.weight / carrying.capacity) * 100) : 0}%` }"
          />
        </span>
        <p
          class="tabular-nums"
          :class="carrying.weight > carrying.capacity ? 'text-danger' : ''"
        >
          {{ t("characters.inventory.carryingOf", { weight: weightText(carrying.weight), capacity: weightText(carrying.capacity) }) }}
        </p>
        <p
          v-if="carrying.weight > carrying.capacity"
          class="text-ink-2 text-[0.8125rem]"
        >
          {{ t("characters.inventory.overloaded") }}
        </p>
      </div>
    </div>
  </section>

  <ModalDialog
    v-model="adding"
    :title="t('characters.inventory.add')"
    :busy="busy"
    width="520px"
  >
    <form
      novalidate
      class="flex flex-col gap-4"
      @submit.prevent="confirmAdd"
    >
      <FormField
        v-slot="f"
        :label="t('characters.inventory.item')"
        required
        :error="addFailure && !addItemId ? addFailure : undefined"
      >
        <ContentReferenceInput
          :id="f.id"
          v-model="addItemId"
          :campaign-id="campaignId"
          :types="['ITEM']"
          icon="nav-gegenstaende"
          :invalid="f.invalid"
          :hint="t('characters.inventory.itemHint')"
        />
      </FormField>
      <FormField
        v-if="addChoosesBase && addItemId"
        v-slot="f"
        :label="t('characters.inventory.base')"
        :hint="t('characters.inventory.baseLater')"
      >
        <BaseItemInput
          :id="f.id"
          v-model="addBaseId"
          :campaign-id="campaignId"
          :item-asset-id="addItemId"
        />
      </FormField>
      <NumberStepper
        v-model="addQuantity"
        :label="t('characters.inventory.quantity')"
        :min="1"
        :max="1000"
      />
      <InfoNote
        v-if="addFailure && addItemId"
        tone="danger"
        announce
      >
        {{ addFailure }}
      </InfoNote>
    </form>
    <template #footer>
      <BaseButton
        :disabled="busy"
        @click="adding = false"
      >
        {{ t("common.actions.cancel") }}
      </BaseButton>
      <BaseButton
        variant="primary"
        :loading="busy"
        @click="confirmAdd"
      >
        {{ t("characters.inventory.addConfirm") }}
      </BaseButton>
    </template>
  </ModalDialog>

  <ModalDialog
    v-model="baseOpen"
    :title="t('characters.inventory.baseTitle', { name: baseEntry ? nameOf(baseEntry) : '' })"
    :busy="busy"
    width="520px"
  >
    <div class="flex flex-col gap-4">
      <FormField
        v-slot="f"
        :label="t('characters.inventory.base')"
        :hint="t('characters.inventory.baseHint')"
      >
        <BaseItemInput
          v-if="baseEntry?.itemAssetId"
          :id="f.id"
          v-model="baseId"
          :campaign-id="campaignId"
          :item-asset-id="baseEntry.itemAssetId"
        />
      </FormField>
      <InfoNote
        v-if="baseFailure"
        tone="danger"
        announce
      >
        {{ baseFailure }}
      </InfoNote>
    </div>
    <template #footer>
      <BaseButton
        :disabled="busy"
        @click="baseEntry = null"
      >
        {{ t("common.actions.cancel") }}
      </BaseButton>
      <BaseButton
        variant="primary"
        :loading="busy"
        @click="confirmBase"
      >
        {{ t("common.actions.save") }}
      </BaseButton>
    </template>
  </ModalDialog>

  <ModalDialog
    v-model="removeOpen"
    :title="t('characters.inventory.removeTitle')"
    :busy="busy"
  >
    <p>{{ t("characters.inventory.removeText", { name: removing ? nameOf(removing) : "" }) }}</p>
    <template #footer>
      <BaseButton
        :disabled="busy"
        @click="removing = null"
      >
        {{ t("common.actions.cancel") }}
      </BaseButton>
      <BaseButton
        variant="danger"
        :loading="busy"
        @click="confirmRemove"
      >
        {{ t("characters.inventory.remove") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>

<style scoped>
.coin {
  border: 2px solid color-mix(in srgb, var(--coin) 65%, var(--color-navy-950));
  background: radial-gradient(circle at 32% 28%, color-mix(in srgb, var(--coin) 55%, var(--color-parchment-card)), var(--coin) 65%);
  box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--coin) 75%, var(--color-parchment-card)), var(--shadow-soft);
}
</style>
