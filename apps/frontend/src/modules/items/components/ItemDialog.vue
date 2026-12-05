<script setup lang="ts">
/**
 * One item to look at, in the view the viewer gets: category, rarity, attunement, the values of
 * its category, the description and (full view) the game master's notes. Shared by the lists of
 * game master and players; later the inventory and the instances open it as well.
 */
import { computed } from "vue";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import StatusBadge from "@/components/base/StatusBadge.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import SafeHtml from "@/components/content/SafeHtml.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";

import { useItemFormat } from "../format";
import { ITEM_CATEGORY_LOOK, ITEM_RARITY_TONE } from "../model";
import { itemQuery } from "../queries";

const open = defineModel<boolean>({ required: true });
const props = defineProps<{ campaignId: string; itemId: string }>();

const { t } = useAppI18n();
const { number } = useFormat();
const format = useItemFormat();
const query = useCampaignQuery(() => props.campaignId, (id) => itemQuery(id, props.itemId));
const item = computed(() => query.data.value);

// i18n-dynamic: items.damageTypes.*, items.weaponProperties.*, items.masteries.*, items.weaponCategories.*, items.combatTypes.*, items.armorCategories.*, items.categories.*, items.rarities.*, items.attunement.*
const values = computed<Array<{ label: string; value: string }>>(() => {
  const it = item.value;
  if (!it) return [];
  const rows: Array<{ label: string; value: string }> = [];
  const add = (label: string, value: string | null | false) => {
    if (value) rows.push({ label, value });
  };
  add(t("items.dialog.cost"), format.cost(it));
  add(t("items.dialog.weight"), format.weight(it.weight));
  if (it.category === "WEAPON") {
    const kind = [it.weaponCategory && t(`items.weaponCategories.${it.weaponCategory}`), it.weaponCombatType && t(`items.combatTypes.${it.weaponCombatType}`)];
    add(t("items.categories.WEAPON"), kind.filter(Boolean).join(", "));
    const dice = it.damageDiceCount && it.damageDiceFaces ? format.dice(it.damageDiceCount, it.damageDiceFaces) : it.damageFixed ? number(it.damageFixed) : "";
    const versatile = it.versatileDiceFaces ? ` (${t("items.dialog.versatile", { dice: format.dice(it.damageDiceCount ?? 1, it.versatileDiceFaces) })})` : "";
    add(t("items.dialog.damage"), dice && `${dice} ${it.damageType ? t(`items.damageTypes.${it.damageType}`) : ""}`.trim() + versatile);
    add(t("items.dialog.range"), it.rangeNormal !== null && t("items.dialog.rangeValue", { normal: number(it.rangeNormal), long: number(it.rangeLong ?? it.rangeNormal) }));
    add(t("items.dialog.properties"), it.weaponProperties.map((property) => t(`items.weaponProperties.${property}`)).join(", "));
    add(t("items.dialog.mastery"), it.masteryProperty && t(`items.masteries.${it.masteryProperty}`));
  }
  if (it.category === "ARMOR" || it.category === "SHIELD") {
    add(t("items.categories.ARMOR"), it.armorCategory && t(`items.armorCategories.${it.armorCategory}`));
    if (it.baseArmorClass !== null) {
      const ac = number(it.baseArmorClass);
      add(
        t("items.dialog.armorClass"),
        it.category === "SHIELD" || it.armorCategory === "SHIELD"
          ? t("items.dialog.shieldBonus", { ac })
          : it.dexterityMode === "FULL"
            ? t("items.dialog.armorFull", { ac })
            : it.dexterityMode === "CAPPED"
              ? t("items.dialog.armorCapped", { ac, cap: number(it.dexterityCap ?? 0) })
              : ac,
      );
    }
    add(t("items.dialog.strength"), it.strengthRequirement !== null && number(it.strengthRequirement));
    if (it.stealthDisadvantage) rows.push({ label: t("items.dialog.properties"), value: t("items.dialog.stealth") });
  }
  add(t("items.dialog.magicBonus"), it.magicBonus !== 0 && `${it.magicBonus > 0 ? "+" : ""}${number(it.magicBonus)}`);
  add(t("items.dialog.charges"), it.chargesMaximum !== null && number(it.chargesMaximum));
  add(t("items.dialog.attunementPrerequisite"), it.attunementPrerequisite);
  return rows;
});
</script>

<template>
  <ModalDialog
    v-model="open"
    :title="item?.name ?? t('items.dialog.title')"
    width="640px"
  >
    <SkeletonSwitch :loading="query.isPending.value">
      <template #skeleton>
        <div class="grid gap-3">
          <Skeleton shape="chip" />
          <Skeleton
            shape="text"
            :lines="2"
          />
          <Skeleton
            shape="block"
            height="8rem"
          />
        </div>
      </template>
      <InfoNote
        v-if="query.isError.value"
        tone="danger"
      >
        {{ t(errorMessageKey(query.error.value)) }}
      </InfoNote>
      <div
        v-else-if="item"
        class="grid gap-4"
      >
        <div class="flex flex-wrap gap-2">
          <Badge
            :tone="ITEM_CATEGORY_LOOK[item.category].tone"
            :icon="ITEM_CATEGORY_LOOK[item.category].icon"
          >
            {{ t(`items.categories.${item.category}`) }}
          </Badge>
          <Badge
            v-if="item.rarity"
            :tone="ITEM_RARITY_TONE[item.rarity]"
          >
            {{ t(`items.rarities.${item.rarity}`) }}
          </Badge>
          <Badge
            v-if="item.attunementMode !== 'NONE'"
            tone="outline"
            icon="ui-sparkle"
          >
            {{ t("items.columns.attunement") }}: {{ t(`items.attunement.${item.attunementMode}`) }}
          </Badge>
          <Badge
            v-if="item.isMagical && item.category !== 'MAGIC_ITEM'"
            tone="violet"
          >
            {{ t("items.dialog.magical") }}
          </Badge>
          <StatusBadge
            v-if="item.view === 'FULL' && item.status !== 'ACTIVE'"
            :status="item.status"
          />
        </div>
        <p
          v-if="item.summary"
          class="text-[1rem]"
        >
          {{ item.summary }}
        </p>
        <dl
          v-if="values.length"
          class="grid gap-x-6 gap-y-2 sm:grid-cols-[max-content_minmax(0,1fr)]"
        >
          <template
            v-for="row in values"
            :key="row.label + row.value"
          >
            <dt class="label">
              {{ row.label }}
            </dt>
            <dd class="num">
              {{ row.value }}
            </dd>
          </template>
        </dl>
        <SafeHtml
          v-if="item.descriptionHtml"
          :html="item.descriptionHtml"
        />
        <p
          v-else-if="!item.summary"
          class="text-ink-2"
        >
          {{ t("items.dialog.noDescription") }}
        </p>
        <section
          v-if="item.view === 'FULL' && item.gmNotesHtml"
          class="card-sunk p-3"
        >
          <h3 class="label mb-1 flex items-center gap-1.5">
            <Icon
              name="ui-lock"
              :size="16"
            />
            {{ t("items.dialog.gmNotes") }}
          </h3>
          <SafeHtml :html="item.gmNotesHtml" />
        </section>
      </div>
    </SkeletonSwitch>
    <template #footer>
      <span />
      <BaseButton @click="open = false">
        {{ t("common.actions.close") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>
