<script setup lang="ts">
/**
 * One spell to look at, in the view the viewer gets. Top: the cover picture (or the school's
 * symbol), level and school, badges (ritual, concentration, status) and the short description.
 * Below, each under its own heading: casting time, range, components and duration as tiles, the
 * details (materials, requirements, targets, spell lists), the description, what happens at
 * higher levels and the spell's own sections. Shared by the lists of game master and players;
 * character sheets will open it as well.
 */
import { useQuery } from "@tanstack/vue-query";
import { computed, useId } from "vue";
import type { RouteLocationRaw } from "vue-router";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import Icon from "@/components/base/Icon.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import StatusBadge from "@/components/base/StatusBadge.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import SafeHtml from "@/components/content/SafeHtml.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import MediaImage from "@/modules/media/components/MediaImage.vue";
import { assetCoversQuery } from "@/modules/media/queries";
import { useDistance } from "@/modules/campaign-settings/distance";

import { useSpellFormat } from "../format";
import { SPELL_SCHOOL_ICON } from "../model";
import { spellListsOfSpellQuery, spellQuery } from "../queries";
import SpellWorkings from "./SpellWorkings.vue";

const open = defineModel<boolean>({ required: true });
const props = defineProps<{
  campaignId: string;
  spellId: string;
  /** Where the editor of this spell is, for those who may change it; without it no edit button. */
  editTo?: RouteLocationRaw;
}>();

const { t } = useAppI18n();
const sectionId = useId();
const { number } = useFormat();
const format = useSpellFormat();
const query = useCampaignQuery(() => props.campaignId, (id) => spellQuery(id, props.spellId));
const spell = computed(() => query.data.value);
const lists = useCampaignQuery(() => props.campaignId, (id) => spellListsOfSpellQuery(id, props.spellId));
const covers = useQuery(
  computed(() => ({
    ...assetCoversQuery(props.campaignId, spell.value ? [spell.value.assetId] : []),
    enabled: !!spell.value,
  })),
);
const cover = computed(() => (spell.value ? (covers.data.value?.get(spell.value.assetId) ?? null) : null));

type Row = { label: string; value: string; hint?: string };

// i18n-dynamic: spells.schools.*, spells.requirements.*, spells.targetTypes.*, spells.areaShapes.*, spells.areaUnits.*, common.rules.currencies.*
/** Casting time, range, components and duration: what a player needs at the table. */
const tiles = computed<Row[]>(() => {
  const it = spell.value;
  if (!it) return [];
  return [
    { label: t("spells.dialog.castingTime"), value: format.castingTime(it), ...(it.castingTrigger ? { hint: it.castingTrigger } : {}) },
    { label: t("spells.dialog.range"), value: format.range(it) },
    { label: t("spells.dialog.components"), value: format.components(it) },
    { label: t("spells.dialog.duration"), value: format.duration(it), ...(it.requiresConcentration ? { hint: t("spells.concentration") } : {}) },
  ];
});

const distance = useDistance();
const area = (target: NonNullable<typeof spell.value>["targets"][number]) => {
  const shape = target.area;
  if (!shape) return "";
  const size = shape.unit === "FEET" ? distance.format(shape.size) : t(`spells.areaUnits.${shape.unit}`, shape.size, { count: number(shape.size) });
  return t(`spells.areaShapes.${shape.shape}`, { size });
};

/** Materials, requirements, targets and the lists the spell belongs to, as a short list of facts. */
const facts = computed<Row[]>(() => {
  const it = spell.value;
  if (!it) return [];
  const rows: Row[] = [];
  for (const material of it.materials) {
    const cost = material.costAmount !== null && material.currency ? `${number(material.costAmount)} ${t(`common.rules.currencies.${material.currency}`)}` : "";
    const notes = [cost, material.consumed && t("spells.dialog.consumed"), material.replaceableByFocus && t("spells.dialog.focusAllowed")].filter(Boolean);
    rows.push({ label: t("spells.dialog.material"), value: material.description, ...(notes.length ? { hint: notes.join(" · ") } : {}) });
  }
  for (const requirement of it.requirements) {
    rows.push({ label: t(`spells.requirements.${requirement.type}`), value: requirement.details ?? t("spells.dialog.required") });
  }
  for (const target of it.targets) {
    const count =
      target.maximumCount !== null && target.maximumCount > 1
        ? t("spells.dialog.targetCount", { min: number(target.minimumCount ?? 1), max: number(target.maximumCount) })
        : "";
    rows.push({
      label: t("spells.dialog.target"),
      value: [t(`spells.targetTypes.${target.targetType}`), count, area(target)].filter(Boolean).join(" · "),
      ...(target.description ? { hint: target.description } : {}),
    });
  }
  const names = (lists.data.value?.lists ?? []).map((list) => list.name);
  if (names.length) rows.push({ label: t("spells.dialog.lists"), value: names.join(", ") });
  return rows;
});

const sections = computed(() => [...(spell.value?.sections ?? [])].sort((a, b) => a.displayOrder - b.displayOrder));
</script>

<template>
  <ModalDialog
    v-model="open"
    :title="spell?.name ?? t('spells.dialog.title')"
    width="720px"
  >
    <SkeletonSwitch :loading="query.isPending.value">
      <template #skeleton>
        <div class="grid gap-5 sm:grid-cols-[10rem_minmax(0,1fr)]">
          <Skeleton
            shape="block"
            height="10rem"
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
        v-else-if="spell"
        class="grid gap-6"
      >
        <div class="grid gap-5 sm:grid-cols-[10rem_minmax(0,1fr)]">
          <div class="mx-auto flex aspect-square w-40 items-center justify-center overflow-hidden rounded-card border border-line bg-parchment-sunk sm:w-full">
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
              :name="SPELL_SCHOOL_ICON[spell.school]"
              :size="56"
              class="text-brand"
            />
          </div>
          <div class="flex min-w-0 flex-col gap-3">
            <p class="eyebrow flex items-center gap-1.5 text-gold">
              <Icon
                :name="SPELL_SCHOOL_ICON[spell.school]"
                :size="16"
              />
              {{ spell.level === 0 ? t("spells.dialog.cantripOf", { school: t(`spells.schools.${spell.school}`) }) : t("spells.dialog.levelOf", { level: spell.level, school: t(`spells.schools.${spell.school}`) }) }}
            </p>
            <div
              v-if="spell.isRitual || spell.requiresConcentration || (spell.view === 'FULL' && spell.status !== 'ACTIVE')"
              class="flex flex-wrap gap-2"
            >
              <Badge
                v-if="spell.isRitual"
                tone="outline"
                icon="orig-buch"
              >
                {{ t("spells.ritual") }}
              </Badge>
              <Badge
                v-if="spell.requiresConcentration"
                tone="outline"
                icon="ui-target"
              >
                {{ t("spells.concentration") }}
              </Badge>
              <StatusBadge
                v-if="spell.view === 'FULL' && spell.status !== 'ACTIVE'"
                :status="spell.status"
              />
            </div>
            <p
              v-if="spell.summary"
              class="border-t border-gold-soft pt-3 font-heading text-[1.125rem] leading-snug text-heading italic"
            >
              {{ spell.summary }}
            </p>
            <p
              v-else-if="!spell.descriptionHtml"
              class="border-t border-gold-soft pt-3 text-ink-2"
            >
              {{ t("spells.dialog.noDescription") }}
            </p>
          </div>
        </div>

        <section
          class="grid gap-3"
          :aria-labelledby="`${sectionId}-values`"
        >
          <h3
            :id="`${sectionId}-values`"
            class="dialog-heading"
          >
            {{ t("spells.dialog.values") }}
          </h3>
          <ul class="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <li
              v-for="tile in tiles"
              :key="tile.label"
              class="card-sunk flex flex-col px-3 py-2"
            >
              <span class="text-[0.8125rem] text-ink-2">{{ tile.label }}</span>
              <span class="font-heading text-[1.125rem] leading-tight font-bold text-heading">{{ tile.value }}</span>
              <span
                v-if="tile.hint"
                class="meta"
              >{{ tile.hint }}</span>
            </li>
          </ul>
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
            {{ t("spells.dialog.details") }}
          </h3>
          <dl class="grid gap-x-8">
            <div
              v-for="(row, index) in facts"
              :key="index"
              class="flex items-baseline justify-between gap-4 border-b border-line py-1.5"
            >
              <dt class="shrink-0 text-ink-2">
                {{ row.label }}
              </dt>
              <dd class="text-right">
                <span class="font-semibold">{{ row.value }}</span>
                <span
                  v-if="row.hint"
                  class="meta block"
                >{{ row.hint }}</span>
              </dd>
            </div>
          </dl>
        </section>

        <SpellWorkings
          :spell="spell"
          :heading-id="`${sectionId}-workings`"
        />

        <section
          v-if="spell.descriptionHtml"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-description`"
        >
          <h3
            :id="`${sectionId}-description`"
            class="dialog-heading"
          >
            {{ t("spells.dialog.description") }}
          </h3>
          <SafeHtml :html="spell.descriptionHtml" />
        </section>

        <section
          v-if="spell.higherLevelDescriptionHtml"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-higher`"
        >
          <h3
            :id="`${sectionId}-higher`"
            class="dialog-heading"
          >
            {{ spell.level === 0 ? t("spells.dialog.cantripUpgrade") : t("spells.dialog.higherLevels") }}
          </h3>
          <SafeHtml :html="spell.higherLevelDescriptionHtml" />
        </section>

        <section
          v-for="part in sections"
          :key="part.key"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-section-${part.key}`"
        >
          <h3
            :id="`${sectionId}-section-${part.key}`"
            class="dialog-heading"
          >
            {{ part.title }}
          </h3>
          <SafeHtml :html="part.contentHtml" />
        </section>
      </div>
    </SkeletonSwitch>
    <template #footer>
      <BaseButton
        v-if="editTo && spell?.view === 'FULL' && spell.scope === 'CAMPAIGN' && spell.status !== 'ARCHIVED'"
        icon="aktion-bearbeiten"
        :to="editTo"
      >
        {{ t("spells.editor.edit") }}
      </BaseButton>
      <span v-else />
      <BaseButton @click="open = false">
        {{ t("common.actions.close") }}
      </BaseButton>
    </template>
  </ModalDialog>
</template>

<style scoped>
/* Section heads of the dialog (also in `SpellWorkings`): serif in the brand colour over a fine golden rule. */
:deep(.dialog-heading) {
  border-bottom: 1px solid var(--color-gold-soft);
  padding-bottom: 0.25rem;
  font-family: var(--font-heading);
  font-size: 1.0625rem;
  font-weight: 700;
  color: var(--color-brand);
}
</style>
