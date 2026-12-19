<script setup lang="ts">
/**
 * One monster to look at, in the view the viewer gets. Top: picture, kind, name players use, badges
 * (challenge rating, what players know), then the short description. Game master and editors see
 * the whole stat block, the habitats, the loot (items opening their own view) and their notes;
 * players see what the monster's knowledge level tells them: size and type always, from "known"
 * on alignment, challenge rating, habitats and languages, at "full" the stat block areas the game
 * master revealed. Shared by the list's dialog, peeks and pinned windows.
 */
import { useQuery } from "@tanstack/vue-query";
import { computed, useId } from "vue";

import Badge from "@/components/base/Badge.vue";
import Icon from "@/components/base/Icon.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import StatusBadge from "@/components/base/StatusBadge.vue";
import ReferenceName from "@/components/content/ReferenceName.vue";
import SafeHtml from "@/components/content/SafeHtml.vue";
import StatTile from "@/components/data/StatTile.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useContentOpener } from "@/core/content/contentOpener";
import { useAppI18n } from "@/core/i18n";
import { useFormat } from "@/core/i18n/format";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import StatBlockTraits from "@/modules/actors/components/StatBlockTraits.vue";
import StatBlockView from "@/modules/actors/components/StatBlockView.vue";
import { useStatBlockFormat } from "@/modules/actors/format";
import InvolvedEncounters from "@/modules/encounters/components/InvolvedEncounters.vue";
import { assetCoversQuery } from "@/modules/media/queries";

import { useMonsterFormat } from "../format";
import { CREATURE_TYPE_TONE, MONSTER_KNOWLEDGE_TONE, REVEALED_SECTIONS } from "../model";
import { monsterQuery } from "../queries";
import MonsterImage from "./MonsterImage.vue";

const props = defineProps<{
  campaignId: string;
  monsterId: string;
}>();

// i18n-dynamic: monsters.habitats.*, monsters.knowledge.*, monsters.sections.*, actors.defenseTypes.*
const { t } = useAppI18n();
const format = useFormat();
const rules = useRuleLabels();
const monsterFormat = useMonsterFormat();
const statFormat = useStatBlockFormat();
const sectionId = useId();
const opener = useContentOpener();
const query = useCampaignQuery(() => props.campaignId, (id) => monsterQuery(id, props.monsterId));
const monster = computed(() => query.data.value);
const covers = useQuery(
  computed(() => ({
    ...assetCoversQuery(props.campaignId, monster.value ? [monster.value.assetId] : []),
    enabled: !!monster.value,
  })),
);
const cover = computed(() => (monster.value ? (covers.data.value?.get(monster.value.assetId) ?? null) : null));

/** Opens named content where the viewer may (null: shown as plain text). */
const openerOf = (assetId: string, assetType: string) => {
  const asset = { id: assetId, assetType };
  return opener.canOpen(asset) ? () => opener.open(asset) : null;
};

const creature = computed(() => {
  const value = monster.value;
  if (!value) return null;
  return value.view === "FULL" ? value.statBlock : value;
});
const habitats = computed(() => format.list((monster.value?.habitats ?? []).map((habitat) => t(`monsters.habitats.${habitat}`))));

/** What players read of the stat block (null before full knowledge). */
const playerBlock = computed(() => (monster.value?.view === "PLAYER" ? monster.value.statBlock : null));
const playerLines = computed(() => {
  const block = playerBlock.value;
  if (!block) return [];
  return [
    ...(block.defenses
      ? statFormat.defenses(block.defenses).map((entry) => ({ key: entry.type, label: t(`actors.defenseTypes.${entry.type}`), text: entry.text }))
      : []),
    ...(block.senses?.length ? [{ key: "senses", label: t("actors.statBlock.senses"), text: statFormat.senses(block.senses) }] : []),
  ];
});
const playerTraits = computed(() => [...(playerBlock.value?.traits ?? []), ...(playerBlock.value?.actions ?? [])]);
/** Areas the game master hasn't revealed yet, so players know there is more. */
const hiddenSections = computed(() => {
  const block = playerBlock.value;
  if (!block) return [];
  const shown = {
    ARMOR_CLASS: block.armorClass !== null,
    DEFENSES: block.defenses !== null,
    SPEEDS_SENSES: block.speeds !== null,
    TRAITS: block.traits !== null,
    ACTIONS: block.actions !== null,
  };
  return REVEALED_SECTIONS.filter((section) => !shown[section]);
});
</script>

<template>
  <!-- A container: the layout follows the room of the frame (dialog, column, sheet), not the screen. -->
  <div class="@container">
    <SkeletonSwitch :loading="query.isPending.value">
      <template #skeleton>
        <div class="grid content-start gap-3">
          <div class="flex items-center gap-4">
            <Skeleton
              shape="circle"
              size="7rem"
            />
            <Skeleton
              shape="text"
              :lines="2"
            />
          </div>
          <Skeleton
            shape="block"
            height="10rem"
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
        v-else-if="monster && creature"
        class="grid gap-6"
      >
        <div class="flex flex-col gap-4 @md:flex-row @md:items-start">
          <MonsterImage
            :campaign-id="campaignId"
            :cover="cover"
            :size="112"
            variant="display"
            :alt="cover?.altText ?? ''"
          />
          <div class="flex min-w-0 flex-1 flex-col gap-3">
            <p class="eyebrow flex flex-wrap items-center gap-1.5 text-gold">
              <Icon
                name="nav-monster"
                :size="16"
              />
              {{ t("monsters.dialog.title") }}
            </p>
            <p
              v-if="monster.epithet"
              class="font-heading text-[1.0625rem] text-ink-2 italic"
            >
              {{ monster.view === "FULL" ? t("monsters.dialog.epithet", { epithet: monster.epithet }) : monster.epithet }}
            </p>
            <div class="flex flex-wrap gap-2">
              <Badge :tone="CREATURE_TYPE_TONE[creature.creatureType] ?? 'neutral'">
                {{ rules.creatureType(creature.creatureType) }}
              </Badge>
              <Badge
                v-if="monster.challengeRating !== null"
                tone="burgundy"
              >
                {{ t("monsters.dialog.challengeBadge", { rating: monster.challengeRating }) }}
              </Badge>
              <template v-if="monster.view === 'FULL'">
                <Badge
                  :tone="MONSTER_KNOWLEDGE_TONE[monster.knowledge]"
                  icon="ui-eye"
                >
                  {{ t("monsters.dialog.knowledgeBadge", { level: t(`monsters.knowledge.${monster.knowledge}`) }) }}
                </Badge>
                <StatusBadge
                  v-if="monster.status !== 'ACTIVE'"
                  :status="monster.status"
                />
              </template>
            </div>
            <!-- The full view's stat block starts with this line itself. -->
            <p
              v-if="monster.view === 'PLAYER'"
              class="text-[0.9375rem] text-ink-2"
            >
              {{ statFormat.typeLine(creature) }}
            </p>
            <dl
              v-if="monster.habitats?.length || (monster.view === 'PLAYER' && monster.languages)"
              class="grid gap-x-6 gap-y-1 @md:grid-cols-[auto_1fr]"
            >
              <template v-if="monster.habitats?.length">
                <dt class="text-[0.875rem] text-ink-2">
                  {{ t("monsters.dialog.habitats") }}
                </dt>
                <dd class="mb-1 @md:mb-0">
                  {{ habitats }}
                </dd>
              </template>
              <template v-if="monster.view === 'PLAYER' && monster.languages">
                <dt class="text-[0.875rem] text-ink-2">
                  {{ t("actors.statBlock.languages") }}
                </dt>
                <dd class="mb-1 @md:mb-0">
                  {{ statFormat.languages(monster.languages) }}
                </dd>
              </template>
            </dl>
          </div>
        </div>
        <p
          v-if="monster.summary"
          class="-mt-2 border-t border-gold-soft pt-3 font-heading text-[1.125rem] leading-snug text-heading italic"
        >
          {{ monster.summary }}
        </p>

        <section
          v-if="monster.view === 'FULL'"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-statblock`"
        >
          <h3
            :id="`${sectionId}-statblock`"
            class="dialog-heading"
          >
            {{ t("monsters.dialog.statBlock") }}
          </h3>
          <StatBlockView
            :block="monster.statBlock"
            :rank="monsterFormat.rank(monster.challengeRating, monster.experience, monster.statBlock.derived.proficiencyBonus)"
          />
        </section>

        <section
          v-else-if="playerBlock"
          class="grid gap-3"
          :aria-labelledby="`${sectionId}-statblock`"
        >
          <h3
            :id="`${sectionId}-statblock`"
            class="dialog-heading"
          >
            {{ t("monsters.dialog.whatYouKnow") }}
          </h3>
          <div
            v-if="playerBlock.armorClass || playerBlock.speeds"
            class="grid grid-cols-2 gap-2"
          >
            <StatTile
              v-if="playerBlock.armorClass"
              :label="t('actors.statBlock.armorClass')"
              :value="String(playerBlock.armorClass.value)"
              :hint="playerBlock.armorClass.note ?? undefined"
            />
            <StatTile
              v-if="playerBlock.speeds"
              :label="t('actors.statBlock.speed')"
              :value="statFormat.speedFigure(playerBlock.speeds).value"
              :hint="statFormat.speedFigure(playerBlock.speeds).hint"
            />
          </div>
          <dl
            v-if="playerLines.length"
            class="grid gap-1 text-[0.9375rem]"
          >
            <div
              v-for="line in playerLines"
              :key="line.key"
            >
              <dt class="inline font-semibold">
                {{ line.label }}
              </dt>
              <dd class="inline">
                {{ " " }}{{ line.text }}
              </dd>
            </div>
          </dl>
          <StatBlockTraits
            v-if="playerTraits.length"
            :traits="playerTraits"
            :legendary-actions="playerBlock.legendaryActions"
          />
          <p
            v-if="hiddenSections.length"
            class="meta"
          >
            {{ t("monsters.dialog.notRevealed", { sections: format.list(hiddenSections.map((section) => t(`monsters.sections.${section}`))) }) }}
          </p>
        </section>

        <section
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-description`"
        >
          <h3
            :id="`${sectionId}-description`"
            class="dialog-heading"
          >
            {{ t("monsters.dialog.description") }}
          </h3>
          <SafeHtml
            v-if="monster.descriptionHtml"
            :html="monster.descriptionHtml"
          />
          <p
            v-else
            class="text-ink-2"
          >
            {{ t("monsters.dialog.noDescription") }}
          </p>
        </section>

        <section
          v-if="monster.view === 'FULL' && (monster.loot.items.length || monster.loot.coins.length)"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-loot`"
        >
          <h3
            :id="`${sectionId}-loot`"
            class="dialog-heading flex items-center gap-2"
          >
            {{ t("monsters.dialog.loot") }}
            <Icon
              name="ui-lock"
              :size="16"
              :label="t('monsters.dialog.gmOnly')"
            />
          </h3>
          <ul class="grid gap-2 @md:grid-cols-2">
            <li
              v-for="entry in monster.loot.items"
              :key="entry.itemAssetId"
              class="card-sunk flex items-center justify-between gap-2 px-3 py-2"
            >
              <span>
                <span class="num">{{ entry.quantity.replace("d", t("actors.statBlock.dieLetter")) }} × </span>
                <ReferenceName
                  :name="entry.name ?? t('common.reference.unknown')"
                  :open="entry.name ? openerOf(entry.itemAssetId, 'ITEM') : null"
                />
              </span>
              <span
                v-if="entry.chance < 100"
                class="meta num"
              >{{ t("monsters.dialog.chance", { chance: entry.chance }) }}</span>
            </li>
            <li
              v-for="coins in monster.loot.coins"
              :key="coins.currency"
              class="card-sunk flex items-center gap-2 px-3 py-2"
            >
              <Icon
                name="orig-truhe"
                :size="16"
                class="text-gold"
              />
              <span class="num">{{ coins.amount.replace("d", t("actors.statBlock.dieLetter")) }} {{ rules.currency(coins.currency) }}</span>
            </li>
          </ul>
        </section>

        <!-- Players never get encounters by monster. -->
        <InvolvedEncounters
          v-if="monster.view === 'FULL'"
          :campaign-id="campaignId"
          :asset-id="monster.assetId"
        />

        <section
          v-if="monster.view === 'FULL' && monster.gmNotes"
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
            {{ t("monsters.dialog.gmNotes") }}
          </h3>
          <p class="whitespace-pre-line">
            {{ monster.gmNotes }}
          </p>
        </section>
      </div>
    </SkeletonSwitch>
  </div>
</template>

<style scoped>
/* Section heads of the dialog: serif in the brand colour over a fine golden rule (like persons). */
.dialog-heading {
  border-bottom: 1px solid var(--color-gold-soft);
  padding-bottom: 0.25rem;
  font-family: var(--font-heading);
  font-size: 1.0625rem;
  font-weight: 700;
  color: var(--color-brand);
}
</style>
