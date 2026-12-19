<script setup lang="ts">
/**
 * One quest to look at, in the view the viewer gets. Top: its picture (once it has one), kind, state, runs, giver, hand-in and
 * place (each opening its own view), the short description; for game master and editors the state
 * with its menu. Below, each under its own heading: goals with their progress (ticked off right here
 * by those who may change the quest), prerequisites (full view), items by role, the reward (the
 * reputation only in the full view), the description and the game master's notes. Shared by the
 * list's dialog, peeks and pinned windows.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, useId } from "vue";

import Badge from "@/components/base/Badge.vue";
import CheckBox from "@/components/base/CheckBox.vue";
import Icon from "@/components/base/Icon.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import StatusBadge from "@/components/base/StatusBadge.vue";
import ReferenceName from "@/components/content/ReferenceName.vue";
import SafeHtml from "@/components/content/SafeHtml.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import { errorMessageKey } from "@/core/api/errors";
import { useErrorText } from "@/core/api/errorText";
import { campaignKey } from "@/core/api/queryClient";
import { useCurrentCampaign } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useContentOpener } from "@/core/content/contentOpener";
import { useAppI18n } from "@/core/i18n";
import { useCan } from "@/core/permissions/useCan";
import { useToast } from "@/core/ui/toast";
import { assetCoversQuery } from "@/modules/media/queries";

import { type FullQuest, type QuestItemRole, updateQuest, getFullQuest } from "../api";
import { useQuestFormat } from "../format";
import { QUEST_ITEM_ROLES, QUEST_STATE_LOOK, QUEST_TYPE_TONE, refOf } from "../model";
import { questQuery } from "../queries";
import QuestImage from "./QuestImage.vue";
import QuestStateBar from "./QuestStateBar.vue";

const props = defineProps<{
  campaignId: string;
  questId: string;
}>();

// i18n-dynamic: quests.types.*, quests.states.*, quests.itemRoles.*
const { t } = useAppI18n();
const sectionId = useId();
const opener = useContentOpener();
const questFormat = useQuestFormat();
const toast = useToast();
const errorText = useErrorText();
const queryClient = useQueryClient();
const { can } = useCan();
const { campaign } = useCurrentCampaign();
const query = useCampaignQuery(() => props.campaignId, (id) => questQuery(id, props.questId));
const quest = computed(() => query.data.value);
const covers = useQuery(
  computed(() => ({
    ...assetCoversQuery(props.campaignId, quest.value ? [quest.value.assetId] : []),
    enabled: !!quest.value,
  })),
);
/** The picture shows only once the quest has one (no sign in its place, unlike the list). */
const cover = computed(() => (quest.value ? (covers.data.value?.get(quest.value.assetId) ?? null) : null));

/** The full view of a quest the viewer may change right here (state, goals); not in a read-only campaign. */
const writable = computed(() => quest.value?.view === "FULL" && quest.value.status !== "ARCHIVED" && !campaign.value?.readOnly);
const full = computed(() => (quest.value?.view === "FULL" ? quest.value : null));

/** Opens named content where the viewer may (null: shown as plain text). */
const openerOf = (assetId: string | null | undefined) => {
  const ref = quest.value ? refOf(quest.value.references, assetId) : null;
  if (!ref) return null;
  const asset = { id: ref.assetId, assetType: ref.assetType };
  return opener.canOpen(asset) ? () => opener.open(asset) : null;
};
const nameOf = (assetId: string | null | undefined) => (quest.value ? refOf(quest.value.references, assetId) : null);

const giver = computed(() => nameOf(quest.value?.giverAssetId));
const handIn = computed(() => nameOf(quest.value?.handInAssetId));
const location = computed(() => nameOf(quest.value?.locationAssetId));

/** Items by role, in the order needed, found, handed in; only those the reader reads are named. */
const itemGroups = computed(() =>
  QUEST_ITEM_ROLES.map((role) => ({
    role,
    items: (quest.value?.items ?? []).filter((item) => item.role === role && nameOf(item.itemAssetId)),
  })).filter((group) => group.items.length),
);
const ROLE_ICON: Record<QuestItemRole, "ui-target" | "aktion-suchen" | "orig-truhe"> = {
  NEEDED: "ui-target",
  FOUND: "aktion-suchen",
  HANDED_IN: "orig-truhe",
};

const rewardItems = computed(() => (quest.value?.rewards.items ?? []).filter((item) => nameOf(item.itemAssetId)));
const hasReward = computed(() => {
  const rewards = quest.value?.rewards;
  if (!rewards) return false;
  return !!rewards.experience || rewards.coins.length > 0 || rewardItems.value.length > 0 || !!rewards.other || (full.value?.rewards.reputation.length ?? 0) > 0;
});

/**
 * Ticking a goal off sends the goals with both versions; somebody else's change of the goals meanwhile
 * is a 412. The goals sent are the original ones: the page may show a translation.
 */
const goalMutation = useMutation({
  mutationFn: async ({ quest: current, key }: { quest: FullQuest; key: string }) => {
    const original = await getFullQuest(props.campaignId, current.id);
    return updateQuest(props.campaignId, current.id, {
      goals: (original ?? current).goals.map((goal) => (goal.key === key ? { ...goal, done: !goal.done } : goal)),
      expectedVersion: current.version,
      expectedAssetVersion: current.assetVersion,
    });
  },
  onError: (error) => toast.show(errorText(error), { tone: "danger" }),
  onSettled: () => queryClient.invalidateQueries({ queryKey: campaignKey(props.campaignId, "quests") }),
});
const mayTick = computed(() => writable.value && can("quests.update"));
function toggleGoal(key: string): void {
  if (full.value && !goalMutation.isPending.value) goalMutation.mutate({ quest: full.value, key });
}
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
        v-else-if="quest"
        class="grid gap-6"
      >
        <div class="flex flex-col gap-4 @md:flex-row @md:items-start">
          <QuestImage
            v-if="cover"
            :campaign-id="campaignId"
            :cover="cover"
            :size="112"
            variant="display"
            :alt="cover.altText ?? ''"
          />
          <div class="flex min-w-0 flex-1 flex-col gap-3">
            <p class="eyebrow flex flex-wrap items-center gap-1.5 text-gold">
              <Icon
                name="nav-quests"
                :size="16"
              />
              {{ t("quests.dialog.title") }}
            </p>
            <div class="flex flex-wrap gap-2">
              <Badge :tone="QUEST_TYPE_TONE[quest.type]">
                {{ t(`quests.types.${quest.type}`) }}
              </Badge>
              <Badge
                :tone="QUEST_STATE_LOOK[quest.state].tone"
                :icon="QUEST_STATE_LOOK[quest.state].icon"
              >
                {{ t(`quests.states.${quest.state}`) }}
              </Badge>
              <Badge
                v-if="quest.repeatable"
                tone="outline"
                icon="ui-refresh"
              >
                {{ t("quests.dialog.repeatable") }} · {{ questFormat.run(quest) }}
              </Badge>
              <StatusBadge
                v-if="quest.view === 'FULL' && quest.status !== 'ACTIVE'"
                :status="quest.status"
              />
            </div>
            <dl
              v-if="giver || handIn || location"
              class="grid gap-x-6 gap-y-1 @md:grid-cols-[auto_1fr]"
            >
              <template v-if="giver">
                <dt class="text-[0.875rem] text-ink-2">
                  {{ t("quests.dialog.giver") }}
                </dt>
                <dd class="mb-1 @md:mb-0">
                  <ReferenceName
                    :name="giver.name"
                    :open="openerOf(giver.assetId)"
                  />
                </dd>
              </template>
              <template v-if="handIn">
                <dt class="text-[0.875rem] text-ink-2">
                  {{ t("quests.dialog.handIn") }}
                </dt>
                <dd class="mb-1 @md:mb-0">
                  <ReferenceName
                    :name="handIn.name"
                    :open="openerOf(handIn.assetId)"
                  />
                </dd>
              </template>
              <template v-if="location">
                <dt class="text-[0.875rem] text-ink-2">
                  {{ t("quests.dialog.location") }}
                </dt>
                <dd class="mb-1 @md:mb-0">
                  <ReferenceName
                    :name="location.name"
                    :open="openerOf(location.assetId)"
                  />
                </dd>
              </template>
            </dl>
          </div>
        </div>
        <p
          v-if="quest.summary"
          class="-mt-2 border-t border-gold-soft pt-3 font-heading text-[1.125rem] leading-snug text-heading italic"
        >
          {{ quest.summary }}
        </p>

        <QuestStateBar
          v-if="full && writable && can('quests.changeState')"
          :campaign-id="campaignId"
          :quest="full"
        />

        <section
          v-if="quest.goals.length"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-goals`"
        >
          <h3
            :id="`${sectionId}-goals`"
            class="dialog-heading flex flex-wrap items-baseline justify-between gap-2"
          >
            {{ t("quests.dialog.goals") }}
            <span class="num text-[0.875rem] font-normal text-ink-2">{{ t("quests.progress", { done: quest.progress.done, total: quest.progress.total }) }}</span>
          </h3>
          <ul class="grid gap-1">
            <li
              v-for="goal in quest.goals"
              :key="goal.key"
              class="flex items-start gap-2"
            >
              <CheckBox
                v-if="mayTick"
                :model-value="goal.done"
                :label="goal.text"
                :disabled="goalMutation.isPending.value"
                @update:model-value="toggleGoal(goal.key)"
              />
              <template v-else>
                <Icon
                  :name="goal.done ? 'ui-check-circle' : 'ui-target'"
                  :size="20"
                  class="mt-0.5 shrink-0"
                  :class="goal.done ? 'text-ok' : 'text-ink-3'"
                />
                <span :class="goal.done && 'text-ink-2 line-through'">{{ goal.text }}</span>
                <span class="sr-only">{{ goal.done ? t("quests.dialog.goalDone") : t("quests.dialog.goalOpen") }}</span>
              </template>
              <span class="mt-1 flex shrink-0 flex-wrap gap-1">
                <Badge
                  v-if="goal.optional"
                  tone="outline"
                >{{ t("quests.dialog.optional") }}</Badge>
                <Badge
                  v-if="'hidden' in goal && goal.hidden"
                  tone="neutral"
                  icon="ui-eye-off"
                >{{ t("quests.dialog.hidden") }}</Badge>
              </span>
            </li>
          </ul>
        </section>

        <section
          v-if="full && full.prerequisites.length"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-prerequisites`"
        >
          <h3
            :id="`${sectionId}-prerequisites`"
            class="dialog-heading"
          >
            {{ t("quests.dialog.prerequisites") }}
          </h3>
          <ul class="grid list-disc gap-1 pl-5">
            <li
              v-for="entry in full.prerequisites"
              :key="entry.key"
            >
              {{ questFormat.prerequisite(entry, full.references) }}
            </li>
          </ul>
        </section>

        <section
          v-if="itemGroups.length"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-items`"
        >
          <h3
            :id="`${sectionId}-items`"
            class="dialog-heading"
          >
            {{ t("quests.dialog.items") }}
          </h3>
          <dl class="grid gap-x-6 gap-y-1 @md:grid-cols-[auto_1fr]">
            <template
              v-for="group in itemGroups"
              :key="group.role"
            >
              <dt class="inline-flex items-center gap-1.5 text-[0.875rem] text-ink-2">
                <Icon
                  :name="ROLE_ICON[group.role]"
                  :size="16"
                />
                {{ t(`quests.itemRoles.${group.role}`) }}
              </dt>
              <dd class="mb-1 @md:mb-0">
                <template
                  v-for="(item, index) in group.items"
                  :key="item.itemAssetId"
                >
                  <span v-if="index > 0">, </span>
                  <ReferenceName
                    :name="nameOf(item.itemAssetId)!.name"
                    :open="openerOf(item.itemAssetId)"
                  />
                </template>
              </dd>
            </template>
          </dl>
        </section>

        <section
          v-if="hasReward"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-reward`"
        >
          <h3
            :id="`${sectionId}-reward`"
            class="dialog-heading"
          >
            {{ t("quests.dialog.reward") }}
          </h3>
          <ul class="grid gap-1">
            <li
              v-if="quest.rewards.experience"
              class="num"
            >
              {{ questFormat.experience(quest.rewards.experience) }}
            </li>
            <li
              v-if="quest.rewards.coins.length"
              class="num"
            >
              {{ quest.rewards.coins.map(questFormat.coins).join(" · ") }}
            </li>
            <li
              v-for="item in rewardItems"
              :key="item.itemAssetId"
            >
              <ReferenceName
                :name="nameOf(item.itemAssetId)!.name"
                :open="openerOf(item.itemAssetId)"
              />
              <span
                v-if="item.quantity > 1"
                class="num text-ink-2"
              > × {{ item.quantity }}</span>
            </li>
            <li
              v-if="quest.rewards.other"
              class="whitespace-pre-line"
            >
              {{ quest.rewards.other }}
            </li>
          </ul>
          <div
            v-if="full && full.rewards.reputation.length"
            class="grid gap-1"
          >
            <p class="text-[0.875rem] text-ink-2">
              {{ t("quests.dialog.reputation") }}
            </p>
            <ul class="grid gap-1">
              <li
                v-for="entry in full.rewards.reputation"
                :key="entry.subjectAssetId"
                class="card-sunk flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2"
              >
                <ReferenceName
                  class="flex-1"
                  :name="questFormat.nameOf(full.references, entry.subjectAssetId)"
                  :open="openerOf(entry.subjectAssetId)"
                />
                <span
                  v-if="entry.success"
                  class="num text-[0.875rem] text-ok"
                >{{ t("quests.dialog.onSuccess", { points: questFormat.points(entry.success) }) }}</span>
                <span
                  v-if="entry.failure"
                  class="num text-[0.875rem] text-danger"
                >{{ t("quests.dialog.onFailure", { points: questFormat.points(entry.failure) }) }}</span>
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
            {{ t("quests.dialog.description") }}
          </h3>
          <SafeHtml
            v-if="quest.descriptionHtml"
            :html="quest.descriptionHtml"
          />
          <p
            v-else
            class="text-ink-2"
          >
            {{ t("quests.dialog.noDescription") }}
          </p>
        </section>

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
            {{ t("quests.dialog.gmNotes") }}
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
