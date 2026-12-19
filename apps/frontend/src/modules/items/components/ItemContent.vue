<script setup lang="ts">
/**
 * One item to look at, in the view the viewer gets. Top: the cover picture (or the category's
 * symbol), category, badges and the short description. Below, each under its own heading: the
 * values that matter at the table as tiles (damage, armor class, range, bonus, charges) with the
 * weapon's properties, the remaining details, the description, and for the full view the game
 * master's notes. Shared by the lists of game master and players; later the inventory and the
 * instances open it as well.
 */
import { useQuery } from "@tanstack/vue-query";
import { computed, useId } from "vue";

import Badge from "@/components/base/Badge.vue";
import Icon from "@/components/base/Icon.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import StatusBadge from "@/components/base/StatusBadge.vue";
import SafeHtml from "@/components/content/SafeHtml.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useContentReferences } from "@/core/content/references";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import MediaImage from "@/modules/media/components/MediaImage.vue";
import { assetCoversQuery } from "@/modules/media/queries";
import { metresOfFeet, useDistance } from "@/modules/campaign-settings/distance";

import { useItemFormat } from "../format";
import { ATTUNEMENT_LABEL, ATTUNEMENT_REQUIRED, ITEM_CATEGORY_LOOK, ITEM_RARITY_TONE } from "../model";
import { itemQuery } from "../queries";
import ItemWorkings from "./ItemWorkings.vue";

const props = defineProps<{
  campaignId: string;
  itemId: string;
}>();

const { t } = useAppI18n();
const distance = useDistance();
const sectionId = useId();
const { number } = useFormat();
const format = useItemFormat();
const query = useCampaignQuery(() => props.campaignId, (id) => itemQuery(id, props.itemId));
const item = computed(() => query.data.value);
const covers = useQuery(
  computed(() => ({
    ...assetCoversQuery(props.campaignId, item.value ? [item.value.assetId] : []),
    enabled: !!item.value,
  })),
);
const cover = computed(() => (item.value ? (covers.data.value?.get(item.value.assetId) ?? null) : null));

type Row = { label: string; value: string; hint?: string };
const signed = (value: number) => `${value > 0 ? "+" : ""}${number(value)}`;

// i18n-dynamic: common.rules.damageTypes.*, items.weaponProperties.*, items.masteries.*, items.weaponCategories.*, items.combatTypes.*, items.armorCategories.*, items.categories.*, items.rarities.*, items.toolCategories.*, common.rules.abilities.*, items.capacityUnits.*
/** The values that matter at the table, as tiles. */
const tiles = computed<Row[]>(() => {
  const it = item.value;
  if (!it) return [];
  const rows: Row[] = [];
  if (it.category === "WEAPON") {
    const damage =
      it.damageDiceCount && it.damageDiceFaces
        ? format.dice(it.damageDiceCount, it.damageDiceFaces)
        : it.damageFixed !== null
          ? number(it.damageFixed)
          : null;
    if (damage) {
      const type = it.damageType ? t(`common.rules.damageTypes.${it.damageType}`) : "";
      const versatile = it.versatileDiceFaces
        ? t("items.dialog.versatile", { dice: format.dice(it.damageDiceCount ?? 1, it.versatileDiceFaces) })
        : "";
      rows.push({ label: t("items.dialog.damage"), value: damage, hint: [type, versatile].filter(Boolean).join(" · ") });
    }
    if (it.rangeNormal !== null) {
      rows.push({
        label: t("items.dialog.range"),
        value: distance.metres.value
          ? `${number(metresOfFeet(it.rangeNormal))}/${number(metresOfFeet(it.rangeLong ?? it.rangeNormal))}`
          : `${number(it.rangeNormal)}/${number(it.rangeLong ?? it.rangeNormal)}`,
        hint: distance.suffix.value,
      });
    }
  }
  if ((it.category === "ARMOR" || it.category === "SHIELD") && it.baseArmorClass !== null) {
    const shield = it.category === "SHIELD" || it.armorCategory === "SHIELD";
    rows.push({
      label: t("items.dialog.armorClass"),
      value: shield ? signed(it.baseArmorClass) : number(it.baseArmorClass),
      hint: shield
        ? t("items.dialog.shieldHint")
        : it.dexterityMode === "FULL"
          ? t("items.dialog.dexFull")
          : it.dexterityMode === "CAPPED"
            ? t("items.dialog.dexCapped", { cap: number(it.dexterityCap ?? 0) })
            : t("items.dialog.dexNone"),
    });
  }
  if (it.category === "CONTAINER" && it.capacityValue !== null) {
    rows.push({
      label: t("items.dialog.capacity"),
      value: number(it.capacityValue),
      hint: it.capacityUnit ? t(`items.capacityUnits.${it.capacityUnit}`) : "",
    });
  }
  if (it.magicBonus !== 0) {
    rows.push({
      label: t("items.dialog.magicBonus"),
      value: signed(it.magicBonus),
      hint: (it.baseItem?.category ?? it.category) === "WEAPON" ? t("items.dialog.bonusWeapon") : t("items.dialog.bonusArmor"),
    });
  }
  if (it.chargesMaximum !== null) rows.push({ label: t("items.dialog.charges"), value: number(it.chargesMaximum) });
  return rows;
});

const bases = useContentReferences(() => props.campaignId, () => item.value?.baseItem?.itemAssetIds ?? []);
/** What a piece of a magic weapon or armor can be made of: the named items, else its kind with the limits. */
const baseText = computed(() => {
  const base = item.value?.baseItem;
  if (!base) return null;
  if (base.itemAssetIds.length) return base.itemAssetIds.map((id) => bases.nameOf(id)).join(", ");
  const limits = [
    ...base.weaponCategories.map((value) => t(`items.weaponCategories.${value}`)),
    ...base.combatTypes.map((value) => t(`items.combatTypes.${value}`)),
    ...base.armorCategories.map((value) => t(`items.armorCategories.${value}`)),
  ];
  return limits.length ? limits.join(", ") : t(base.category === "WEAPON" ? "items.dialog.anyWeapon" : "items.dialog.anyArmor");
});

/** Texts of several lines stand below their label over the whole width; short values beside it. */
const isLong = (row: Row) => row.value.length > 30;

/** Everything else worth knowing, as a short list of facts. */
const facts = computed<Row[]>(() => {
  const it = item.value;
  if (!it) return [];
  const rows: Row[] = [];
  const add = (label: string, value: string | null | false | undefined) => {
    if (value) rows.push({ label, value });
  };
  add(t("items.dialog.cost"), format.cost(it));
  add(t("items.dialog.weight"), format.weight(it.weight));
  if (it.category === "WEAPON") {
    add(
      t("items.dialog.weaponKind"),
      [it.weaponCategory && t(`items.weaponCategories.${it.weaponCategory}`), it.weaponCombatType && t(`items.combatTypes.${it.weaponCombatType}`)]
        .filter(Boolean)
        .join(", "),
    );
    add(t("items.dialog.mastery"), it.masteryProperty && t(`items.masteries.${it.masteryProperty}`));
  }
  if (it.category === "ARMOR") {
    add(t("items.dialog.armorKind"), it.armorCategory && t(`items.armorCategories.${it.armorCategory}`));
    add(t("items.dialog.strength"), it.strengthRequirement !== null && number(it.strengthRequirement));
    add(t("items.dialog.stealthLabel"), it.stealthDisadvantage && t("items.dialog.stealth"));
  }
  if (it.category === "TOOL") {
    add(t("items.dialog.toolKind"), it.toolCategory && t(`items.toolCategories.${it.toolCategory}`));
    add(t("items.dialog.toolAbility"), it.toolAbility && t(`common.rules.abilities.${it.toolAbility}`));
  }
  if (it.category === "CONTAINER") add(t("items.dialog.capacityWeight"), it.capacityWeight !== null && format.weight(it.capacityWeight));
  add(t("items.dialog.base"), baseText.value);
  add(t("items.dialog.attunementPrerequisite"), it.attunementPrerequisite);
  return rows;
});
</script>

<template>
  <!-- A container: the layout follows the room of the frame (dialog, column, sheet), not the screen. -->
  <div class="@container">
    <SkeletonSwitch
      :loading="query.isPending.value"
    >
      <template #skeleton>
        <div class="grid gap-5 @md:grid-cols-[13rem_minmax(0,1fr)]">
          <Skeleton
            shape="block"
            height="13rem"
          />
          <div class="grid content-start gap-3">
            <Skeleton shape="chip" />
            <Skeleton
              shape="text"
              :lines="2"
            />
            <Skeleton
              shape="block"
              height="5rem"
            />
          </div>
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
        class="grid gap-6"
      >
        <div class="grid gap-5 @md:grid-cols-[13rem_minmax(0,1fr)]">
          <div class="mx-auto flex aspect-square w-48 items-center justify-center overflow-hidden rounded-card border border-line bg-parchment-sunk @md:w-full">
            <MediaImage
              v-if="cover"
              :campaign-id="campaignId"
              :media-id="cover.mediaId"
              :alt="cover.altText ?? ''"
              variant="display"
              fit="contain"
              class="size-full p-2"
            />
            <Icon
              v-else
              :name="ITEM_CATEGORY_LOOK[item.category].icon"
              :size="56"
              class="text-gold"
            />
          </div>
          <div class="flex min-w-0 flex-col gap-3">
            <p class="eyebrow flex items-center gap-1.5 text-gold">
              <Icon
                :name="ITEM_CATEGORY_LOOK[item.category].icon"
                :size="16"
              />
              {{ t(`items.categories.${item.category}`) }}
            </p>
            <div
              v-if="item.rarity || item.attunementMode !== 'NONE' || item.isMagical || (item.view === 'FULL' && item.status !== 'ACTIVE')"
              class="flex flex-wrap gap-2"
            >
              <Badge
                v-if="item.rarity"
                :tone="ITEM_RARITY_TONE[item.rarity]"
              >
                {{ t(`items.rarities.${item.rarity}`) }}
              </Badge>
              <Badge
                v-if="item.attunementMode === ATTUNEMENT_REQUIRED"
                tone="outline"
                icon="ui-sparkle"
              >
                {{ t(ATTUNEMENT_LABEL) }}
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
              class="border-t border-gold-soft pt-3 font-heading text-[1.125rem] leading-snug text-heading italic"
            >
              {{ item.summary }}
            </p>
            <p
              v-else-if="!item.descriptionHtml"
              class="border-t border-gold-soft pt-3 text-ink-2"
            >
              {{ t("items.dialog.noDescription") }}
            </p>
          </div>
        </div>

        <section
          v-if="tiles.length || (item.category === 'WEAPON' && item.weaponProperties.length)"
          class="grid gap-3"
          :aria-labelledby="`${sectionId}-values`"
        >
          <h3
            :id="`${sectionId}-values`"
            class="dialog-heading"
          >
            {{ t("items.dialog.values") }}
          </h3>
          <ul
            v-if="tiles.length"
            class="grid grid-cols-2 gap-2 @md:grid-cols-3"
          >
            <li
              v-for="tile in tiles"
              :key="tile.label"
              class="card-sunk flex flex-col px-3 py-2"
            >
              <span class="text-[0.8125rem] text-ink-2">{{ tile.label }}</span>
              <span class="num font-heading text-[1.5rem] leading-tight font-bold text-heading">{{ tile.value }}</span>
              <span
                v-if="tile.hint"
                class="meta"
              >{{ tile.hint }}</span>
            </li>
          </ul>
          <div
            v-if="item.category === 'WEAPON' && item.weaponProperties.length"
            class="flex flex-wrap items-center gap-2"
          >
            <span class="text-[0.875rem] text-ink-2">{{ t("items.dialog.properties") }}</span>
            <Badge
              v-for="property in item.weaponProperties"
              :key="property"
              tone="outline"
            >
              {{ t(`items.weaponProperties.${property}`) }}
            </Badge>
          </div>
        </section>

        <section
          v-if="facts.length"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-details`"
        >
          <h3
            :id="`${sectionId}-details`"
            class="dialog-heading"
          >
            {{ t("items.dialog.details") }}
          </h3>
          <dl class="grid gap-x-8 @md:grid-cols-2">
            <div
              v-for="row in facts"
              :key="row.label"
              class="border-b border-line py-1.5"
              :class="isLong(row) ? 'col-span-full' : 'flex items-baseline justify-between gap-4'"
            >
              <dt class="text-ink-2">
                {{ row.label }}
              </dt>
              <dd
                class="num"
                :class="!isLong(row) && 'text-right font-semibold'"
              >
                {{ row.value }}
              </dd>
            </div>
          </dl>
        </section>

        <ItemWorkings
          :campaign-id="campaignId"
          :item="item"
          heading-class="dialog-heading"
          :heading-id="`${sectionId}-effects`"
        />

        <section
          v-if="item.descriptionHtml || item.toolUses"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-description`"
        >
          <h3
            :id="`${sectionId}-description`"
            class="dialog-heading"
          >
            {{ t("items.dialog.description") }}
          </h3>
          <SafeHtml
            v-if="item.descriptionHtml"
            :html="item.descriptionHtml"
          />
          <p
            v-if="item.toolUses"
            class="whitespace-pre-line"
          >
            <span class="font-semibold">{{ t("items.dialog.toolUses") }}:</span> {{ item.toolUses }}
          </p>
        </section>

        <section
          v-if="item.view === 'FULL' && item.gmNotesHtml"
          class="rounded-card border border-line bg-parchment-sunk px-4 py-3"
          :aria-labelledby="`${sectionId}-notes`"
        >
          <h3
            :id="`${sectionId}-notes`"
            class="mb-1.5 flex items-center gap-1.5 text-[0.875rem] font-semibold text-ink-2"
          >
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
  </div>
</template>

<style scoped>
/* Section heads of the dialog (also those of its parts, such as `ItemWorkings`): serif in the
   brand colour over a fine golden rule. */
.dialog-heading,
:deep(.dialog-heading) {
  border-bottom: 1px solid var(--color-gold-soft);
  padding-bottom: 0.25rem;
  font-family: var(--font-heading);
  font-size: 1.0625rem;
  font-weight: 700;
  color: var(--color-brand);
}
</style>
