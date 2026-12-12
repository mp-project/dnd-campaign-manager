<script setup lang="ts">
/**
 * One encounter to look at, in the view the viewer gets. Top: its picture (once it has one), kind,
 * where it stands (a completed one by its outcome), the place and, in the full view, the trigger and
 * the opponents' alignment; the short description; for game master and editors the state with its
 * menu and the difficulty for the group. Below, each under its own heading (full view): opponents
 * with challenge and experience, persons by side, phases, checks, the reward; then the description,
 * the battle map and the game master's notes. Players get the frame: kind, state, place and persons
 * they read, texts and a battle map shown to them. Shared by the list's dialog, peeks and pinned
 * windows.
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
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useContentOpener } from "@/core/content/contentOpener";
import { useAppI18n } from "@/core/i18n";
import { useCan } from "@/core/permissions/useCan";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { assetCoversQuery } from "@/modules/media/queries";
import { monstersQuery } from "@/modules/monsters/queries";
import InvolvedScenes from "@/modules/storylines/components/InvolvedScenes.vue";
import ContentMusic from "@/modules/audio/components/ContentMusic.vue";

import type { EncounterSide } from "../api";
import { useEncounterFormat } from "../format";
import { ENCOUNTER_RATING_TONE, ENCOUNTER_SIDES, ENCOUNTER_TYPE_LOOK, refOf, stateLookOf } from "../model";
import { encounterQuery } from "../queries";
import BattlemapView from "./BattlemapView.vue";
import EncounterDifficultyMeter from "./EncounterDifficultyMeter.vue";
import EncounterImage from "./EncounterImage.vue";
import EncounterStateBar from "./EncounterStateBar.vue";

const props = defineProps<{
  campaignId: string;
  encounterId: string;
}>();

// i18n-dynamic: encounters.types.*, encounters.triggers.*, encounters.alignments.*, encounters.sides.*
const { t } = useAppI18n();
const rules = useRuleLabels();
const sectionId = useId();
const opener = useContentOpener();
const encounterFormat = useEncounterFormat();
const { can } = useCan();
const { campaign } = useCurrentCampaign();
const query = useCampaignQuery(() => props.campaignId, (id) => encounterQuery(id, props.encounterId));
const encounter = computed(() => query.data.value);
const covers = useQuery(
  computed(() => ({
    ...assetCoversQuery(props.campaignId, encounter.value ? [encounter.value.assetId] : []),
    enabled: !!encounter.value,
  })),
);
/** The picture shows only once the encounter has one (no sign in its place, unlike the list). */
const cover = computed(() => (encounter.value ? (covers.data.value?.get(encounter.value.assetId) ?? null) : null));

const full = computed(() => (encounter.value?.view === "FULL" ? encounter.value : null));
/** The full view of an encounter the viewer may move on right here; not in a read-only campaign. */
const writable = computed(() => full.value !== null && full.value.status !== "ARCHIVED" && !campaign.value?.readOnly);

/** Challenge and experience of the monsters, from the campaign's monsters (full view only). */
const monsters = useQuery(
  computed(() => ({ ...monstersQuery(props.campaignId), enabled: full.value !== null && full.value.monsters.length > 0 })),
);
const monsterOf = (assetId: string) => monsters.data.value?.find((monster) => monster.assetId === assetId) ?? null;

/** Opens named content where the viewer may (null: shown as plain text). */
const openerOf = (assetId: string | null | undefined) => {
  const ref = encounter.value ? refOf(encounter.value.references, assetId) : null;
  if (!ref) return null;
  const asset = { id: ref.assetId, assetType: ref.assetType };
  return opener.canOpen(asset) ? () => opener.open(asset) : null;
};
const nameOf = (assetId: string | null | undefined) => (encounter.value ? refOf(encounter.value.references, assetId) : null);
const location = computed(() => nameOf(encounter.value?.locationAssetId));

const opponents = computed(() =>
  (full.value?.monsters ?? []).map((entry) => {
    const monster = monsterOf(entry.monsterAssetId);
    return {
      ...entry,
      name: nameOf(entry.monsterAssetId)?.name ?? t("common.reference.unknown"),
      challenge: monster && monster.view === "FULL" && monster.challengeRating !== null ? `${t("encounters.dialog.challenge")} ${monster.challengeRating}` : null,
      experience: monster && monster.view === "FULL" ? monster.experience * entry.count : null,
    };
  }),
);

/** Persons by side (full view), or those the player reads. */
const personGroups = computed<{ side: EncounterSide | null; ids: string[] }[]>(() => {
  const current = encounter.value;
  if (!current) return [];
  if (current.view === "PLAYER") return current.npcAssetIds.length ? [{ side: null, ids: current.npcAssetIds.filter((id) => nameOf(id)) }] : [];
  return ENCOUNTER_SIDES.map((side) => ({ side, ids: current.npcs.filter((npc) => npc.side === side).map((npc) => npc.npcAssetId) })).filter(
    (group) => group.ids.length,
  );
});

/** A check in words: ability and/or skill with the difficulty class ("Weisheit (Wahrnehmung) SG 15"). */
function checkOf(challenge: { ability: string | null; skill: string | null; dc: number | null }): string {
  const what =
    challenge.ability && challenge.skill
      ? `${rules.ability(challenge.ability)} (${rules.skill(challenge.skill)})`
      : challenge.skill
        ? rules.skill(challenge.skill)
        : challenge.ability
          ? rules.ability(challenge.ability)
          : "";
  const dc = challenge.dc !== null ? t("encounters.dialog.dc", { dc: challenge.dc }) : "";
  return [what, dc].filter(Boolean).join(" ");
}

const rewardItems = computed(() => (full.value?.rewards.items ?? []).filter((item) => nameOf(item.itemAssetId)));
const hasReward = computed(() => {
  const value = full.value;
  if (!value) return false;
  const rewards = value.rewards;
  return !!value.rewardExperience || rewards.coins.length > 0 || rewardItems.value.length > 0 || !!rewards.other || rewards.reputation.length > 0;
});
</script>

<template>
  <!-- A container: the layout follows the room of the frame (dialog, column, sheet), not the screen. -->
  <div class="@container">
    <SkeletonSwitch :loading="query.isPending.value">
      <template #skeleton>
        <div class="grid content-start gap-3">
          <Skeleton
            shape="text"
            :lines="2"
          />
          <Skeleton
            shape="block"
            height="6rem"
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
        v-else-if="encounter"
        class="grid gap-6"
      >
        <div class="flex flex-col gap-4 @md:flex-row @md:items-start">
          <EncounterImage
            v-if="cover"
            :campaign-id="campaignId"
            :cover="cover"
            :type="encounter.type"
            :size="112"
            variant="display"
            :alt="cover.altText ?? ''"
          />
          <div class="flex min-w-0 flex-1 flex-col gap-3">
            <p class="eyebrow flex flex-wrap items-center gap-1.5 text-gold">
              <Icon
                name="nav-encounter"
                :size="16"
              />
              {{ t("encounters.dialog.title") }}
            </p>
            <div class="flex flex-wrap gap-2">
              <Badge
                :tone="ENCOUNTER_TYPE_LOOK[encounter.type].tone"
                :icon="ENCOUNTER_TYPE_LOOK[encounter.type].icon"
              >
                {{ t(`encounters.types.${encounter.type}`) }}
              </Badge>
              <Badge
                :tone="stateLookOf(encounter).tone"
                :icon="stateLookOf(encounter).icon"
              >
                {{ encounterFormat.state(encounter) }}
              </Badge>
              <Badge
                v-if="full && full.difficulty.difficulty"
                :tone="ENCOUNTER_RATING_TONE[full.difficulty.difficulty]"
              >
                {{ encounterFormat.difficulty(full.difficulty.method, full.difficulty.difficulty) }}
              </Badge>
              <StatusBadge
                v-if="full && full.status !== 'ACTIVE'"
                :status="full.status"
              />
            </div>
            <dl
              v-if="location || full?.triggerTiming || full?.triggerText || full?.opposingAlignment"
              class="grid gap-x-6 gap-y-1 @md:grid-cols-[auto_1fr]"
            >
              <template v-if="location">
                <dt class="text-[0.875rem] text-ink-2">
                  {{ t("encounters.dialog.location") }}
                </dt>
                <dd class="mb-1 @md:mb-0">
                  <ReferenceName
                    :name="location.name"
                    :open="openerOf(location.assetId)"
                  />
                </dd>
              </template>
              <template v-if="full && (full.triggerTiming || full.triggerText)">
                <dt class="text-[0.875rem] text-ink-2">
                  {{ t("encounters.dialog.trigger") }}
                </dt>
                <dd class="mb-1 @md:mb-0">
                  <span v-if="full.triggerTiming">{{ t(`encounters.triggers.${full.triggerTiming}`) }}</span>
                  <span v-if="full.triggerTiming && full.triggerText">: </span>
                  <span v-if="full.triggerText">{{ full.triggerText }}</span>
                </dd>
              </template>
              <template v-if="full && full.opposingAlignment">
                <dt class="text-[0.875rem] text-ink-2">
                  {{ t("encounters.dialog.opposingAlignment") }}
                </dt>
                <dd class="mb-1 @md:mb-0">
                  {{ t(`encounters.alignments.${full.opposingAlignment}`) }}
                </dd>
              </template>
            </dl>
          </div>
        </div>
        <p
          v-if="encounter.summary"
          class="-mt-2 border-t border-gold-soft pt-3 font-heading text-[1.125rem] leading-snug text-heading italic"
        >
          {{ encounter.summary }}
        </p>

        <EncounterStateBar
          v-if="full && writable && can('encounters.changeState')"
          :campaign-id="campaignId"
          :encounter="full"
        />

        <EncounterDifficultyMeter
          v-if="full"
          :difficulty="full.difficulty"
          :overridden="full.difficultyOverride !== null"
        />

        <ContentMusic
          v-if="full"
          :campaign-id="campaignId"
          :playlist-asset-id="full.playlistAssetId"
          :sound-asset-ids="full.soundAssetIds"
        />

        <section
          v-if="opponents.length"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-opponents`"
        >
          <h3
            :id="`${sectionId}-opponents`"
            class="dialog-heading"
          >
            {{ t("encounters.dialog.opponents") }}
          </h3>
          <ul class="grid gap-2 @md:grid-cols-2">
            <li
              v-for="entry in opponents"
              :key="entry.monsterAssetId"
              class="card-sunk flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2"
            >
              <span>
                <span class="num">{{ entry.count }} × </span>
                <ReferenceName
                  :name="entry.name"
                  :open="openerOf(entry.monsterAssetId)"
                />
              </span>
              <span
                v-if="entry.challenge || entry.experience !== null"
                class="meta num"
              >
                {{ [entry.challenge, entry.experience !== null ? encounterFormat.experience(entry.experience) : null].filter(Boolean).join(" · ") }}
              </span>
            </li>
          </ul>
        </section>

        <section
          v-if="personGroups.length"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-persons`"
        >
          <h3
            :id="`${sectionId}-persons`"
            class="dialog-heading"
          >
            {{ t("encounters.dialog.persons") }}
          </h3>
          <dl class="grid gap-x-6 gap-y-1 @md:grid-cols-[auto_1fr]">
            <template
              v-for="group in personGroups"
              :key="group.side ?? 'all'"
            >
              <dt
                v-if="group.side"
                class="text-[0.875rem] text-ink-2"
              >
                {{ t(`encounters.sides.${group.side}`) }}
              </dt>
              <dd
                class="mb-1 @md:mb-0"
                :class="!group.side && '@md:col-span-2'"
              >
                <template
                  v-for="(id, index) in group.ids"
                  :key="id"
                >
                  <span v-if="index > 0">, </span>
                  <ReferenceName
                    :name="nameOf(id)?.name ?? t('common.reference.unknown')"
                    :open="openerOf(id)"
                  />
                </template>
              </dd>
            </template>
          </dl>
        </section>

        <section
          v-if="full && full.phases.length"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-phases`"
        >
          <h3
            :id="`${sectionId}-phases`"
            class="dialog-heading"
          >
            {{ t("encounters.dialog.phases") }}
          </h3>
          <ol class="grid gap-2">
            <li
              v-for="(phase, index) in full.phases"
              :key="phase.key"
              class="flex gap-3"
            >
              <span class="num flex size-6 shrink-0 items-center justify-center rounded-full border border-gold text-[0.8125rem] font-semibold text-brand">{{ index + 1 }}</span>
              <div class="min-w-0">
                <p class="font-semibold">
                  {{ phase.name }}
                </p>
                <p
                  v-if="phase.text"
                  class="whitespace-pre-line text-ink-2"
                >
                  {{ phase.text }}
                </p>
              </div>
            </li>
          </ol>
        </section>

        <section
          v-if="full && full.challenges.length"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-challenges`"
        >
          <h3
            :id="`${sectionId}-challenges`"
            class="dialog-heading"
          >
            {{ t("encounters.dialog.challenges") }}
          </h3>
          <ul class="grid gap-2">
            <li
              v-for="challenge in full.challenges"
              :key="challenge.key"
              class="card-sunk grid gap-0.5 px-3 py-2"
            >
              <p class="flex flex-wrap items-baseline justify-between gap-x-3">
                <span class="font-semibold">{{ challenge.name }}</span>
                <span
                  v-if="checkOf(challenge)"
                  class="num text-[0.875rem] text-ink-2"
                >{{ checkOf(challenge) }}</span>
              </p>
              <p
                v-if="challenge.note"
                class="whitespace-pre-line text-[0.9375rem]"
              >
                {{ challenge.note }}
              </p>
            </li>
          </ul>
        </section>

        <section
          v-if="full && hasReward"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-reward`"
        >
          <h3
            :id="`${sectionId}-reward`"
            class="dialog-heading"
          >
            {{ t("encounters.dialog.reward") }}
          </h3>
          <ul class="grid gap-1">
            <li
              v-if="full.rewardExperience"
              class="num"
            >
              {{ encounterFormat.experience(full.rewardExperience) }}
              <span
                v-if="full.rewards.experienceFromMonsters"
                class="meta"
              >{{ t("encounters.dialog.fromMonsters") }}</span>
            </li>
            <li
              v-if="full.rewards.coins.length"
              class="num"
            >
              {{ full.rewards.coins.map(encounterFormat.coins).join(" · ") }}
            </li>
            <li
              v-for="item in rewardItems"
              :key="item.itemAssetId"
            >
              <span
                v-if="item.quantity !== '1'"
                class="num"
              >{{ encounterFormat.quantity(item.quantity) }} × </span>
              <ReferenceName
                :name="nameOf(item.itemAssetId)!.name"
                :open="openerOf(item.itemAssetId)"
              />
            </li>
            <li
              v-if="full.rewards.other"
              class="whitespace-pre-line"
            >
              {{ full.rewards.other }}
            </li>
          </ul>
          <div
            v-if="full.rewards.reputation.length"
            class="grid gap-1"
          >
            <p class="text-[0.875rem] text-ink-2">
              {{ t("encounters.dialog.reputation") }}
            </p>
            <ul class="grid gap-1">
              <li
                v-for="entry in full.rewards.reputation"
                :key="entry.subjectAssetId"
                class="card-sunk flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2"
              >
                <ReferenceName
                  class="flex-1"
                  :name="nameOf(entry.subjectAssetId)?.name ?? t('common.reference.unknown')"
                  :open="openerOf(entry.subjectAssetId)"
                />
                <span
                  v-if="entry.victory"
                  class="num text-[0.875rem] text-ok"
                >{{ t("encounters.dialog.onVictory", { points: encounterFormat.points(entry.victory) }) }}</span>
                <span
                  v-if="entry.defeat"
                  class="num text-[0.875rem] text-danger"
                >{{ t("encounters.dialog.onDefeat", { points: encounterFormat.points(entry.defeat) }) }}</span>
              </li>
            </ul>
          </div>
        </section>

        <section
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-description`"
        >
          <h3
            :id="`${sectionId}-description`"
            class="dialog-heading"
          >
            {{ t("encounters.dialog.description") }}
          </h3>
          <SafeHtml
            v-if="encounter.descriptionHtml"
            :html="encounter.descriptionHtml"
          />
          <p
            v-else
            class="text-ink-2"
          >
            {{ t("encounters.dialog.noDescription") }}
          </p>
        </section>

        <BattlemapView
          :campaign-id="campaignId"
          :asset-id="encounter.assetId"
          :battlemap="encounter.battlemap"
        />

        <InvolvedScenes
          v-if="full"
          :campaign-id="campaignId"
          :asset-id="encounter.assetId"
        />

        <section
          v-if="full && full.gmNotes"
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
            {{ t("encounters.dialog.gmNotes") }}
          </h3>
          <p class="whitespace-pre-line">
            {{ full.gmNotes }}
          </p>
        </section>
      </div>
    </SkeletonSwitch>
  </div>
</template>

<style scoped>
/* Section heads of the dialog: serif in the brand colour over a fine golden rule (like quests). */
.dialog-heading {
  border-bottom: 1px solid var(--color-gold-soft);
  padding-bottom: 0.25rem;
  font-family: var(--font-heading);
  font-size: 1.0625rem;
  font-weight: 700;
  color: var(--color-brand);
}
</style>
