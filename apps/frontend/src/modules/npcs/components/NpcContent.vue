<script setup lang="ts">
/**
 * One person to look at, in the view the viewer gets. Top: portrait, role, name players use,
 * badges and the short description, then species and where the person stays (each opening its own
 * view). Below, each under its own heading: appearance, voice (full view), description, the secret
 * (players once revealed), relationships with other persons, the factions it belongs to and, for
 * the full view, the stat block (with the level) and the game master's notes. Shared by the list's dialog, peeks and pinned windows.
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
import { useCampaignEdition } from "@/core/campaign/campaign";
import { useCampaignQuery } from "@/core/campaign/campaignQuery";
import { useContentOpener } from "@/core/content/contentOpener";
import { useAppI18n, useGlossary } from "@/core/i18n";
import { aroundName, NAME_MARK } from "@/core/i18n/nameInSentence";
import StatBlockView from "@/modules/actors/components/StatBlockView.vue";
import PersonFactions from "@/modules/factions/components/PersonFactions.vue";
import InvolvedEncounters from "@/modules/encounters/components/InvolvedEncounters.vue";
import InvolvedScenes from "@/modules/storylines/components/InvolvedScenes.vue";
import InvolvedQuests from "@/modules/quests/components/InvolvedQuests.vue";
import SubjectReputation from "@/modules/reputation/components/SubjectReputation.vue";
import { assetCoversQuery } from "@/modules/media/queries";

import { NPC_ATTITUDE_LOOK, NPC_LIFE_STATUS_TONE, NPC_ROLE_LOOK, orderRelationships, relationshipKey, speciesNameOf } from "../model";
import { npcQuery } from "../queries";
import NpcPortrait from "./NpcPortrait.vue";

const props = defineProps<{
  campaignId: string;
  npcId: string;
}>();

// i18n-dynamic: npcs.roles.*, npcs.attitudes.*, npcs.lifeStatuses.*, npcs.relationshipLines.*
const { t } = useAppI18n();
const { term: glossary } = useGlossary();
const edition = useCampaignEdition();
const sectionId = useId();
const opener = useContentOpener();
const query = useCampaignQuery(() => props.campaignId, (id) => npcQuery(id, props.npcId));
const npc = computed(() => query.data.value);
const covers = useQuery(
  computed(() => ({
    ...assetCoversQuery(props.campaignId, npc.value ? [npc.value.assetId] : []),
    enabled: !!npc.value,
  })),
);
const cover = computed(() => (npc.value ? (covers.data.value?.get(npc.value.assetId) ?? null) : null));

/** Opens named content where the viewer may (null: shown as plain text). */
const openerOf = (assetId: string, assetType: string) => {
  const asset = { id: assetId, assetType };
  return opener.canOpen(asset) ? () => opener.open(asset) : null;
};

/** Species and place as facts beside the portrait; what isn't known is left out. */
const facts = computed(() => {
  const it = npc.value;
  if (!it) return [];
  const species = speciesNameOf(it);
  return [
    ...(species
      ? [{ key: "species", label: glossary("species", edition.value), name: species, open: it.species ? openerOf(it.species.assetId, "SPECIES") : null }]
      : []),
    ...(it.location
      ? [{ key: "location", label: t("npcs.dialog.location"), name: it.location.name, open: openerOf(it.location.assetId, "LOCATION") }]
      : []),
  ];
});


/**
 * Relationships as sentences from this person's side ("Steht unter Rovan"), the person's own first,
 * then those of others to it; `before`/`after` surround the other person's name, wherever the
 * language puts it.
 */
const relationships = computed(() =>
  orderRelationships(npc.value?.relationships ?? []).map((relation) => {
    return { ...relation, ...aroundName(t(relationshipKey(relation), { name: NAME_MARK })) };
  }),
);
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
        v-else-if="npc"
        class="grid gap-6"
      >
        <div class="flex flex-col gap-4 @md:flex-row @md:items-start">
          <NpcPortrait
            :campaign-id="campaignId"
            :name="npc.name"
            :role="npc.role"
            :cover="cover"
            :size="112"
            variant="display"
            :alt="cover?.altText ?? ''"
          />
          <div class="flex min-w-0 flex-1 flex-col gap-3">
            <p class="eyebrow flex flex-wrap items-center gap-1.5 text-gold">
              <Icon
                name="nav-personen"
                :size="16"
              />
              {{ npc.roleLabel || t("npcs.dialog.title") }}
            </p>
            <!-- The game master learns it is the name players know; players simply read it. -->
            <p
              v-if="npc.epithet"
              class="font-heading text-[1.0625rem] text-ink-2 italic"
            >
              {{ npc.view === "FULL" ? t("npcs.dialog.epithet", { epithet: npc.epithet }) : npc.epithet }}
            </p>
            <div class="flex flex-wrap gap-2">
              <Badge :tone="NPC_ROLE_LOOK[npc.role].tone">
                {{ t(`npcs.roles.${npc.role}`) }}
              </Badge>
              <template v-if="npc.view === 'FULL'">
                <Badge
                  :tone="NPC_ATTITUDE_LOOK[npc.attitude].tone"
                  :icon="NPC_ATTITUDE_LOOK[npc.attitude].icon"
                >
                  {{ t(`npcs.attitudes.${npc.attitude}`) }}
                </Badge>
                <Badge
                  v-if="npc.lifeStatus !== 'ALIVE'"
                  :tone="NPC_LIFE_STATUS_TONE[npc.lifeStatus]"
                >
                  {{ t(`npcs.lifeStatuses.${npc.lifeStatus}`) }}
                </Badge>
                <StatusBadge
                  v-if="npc.status !== 'ACTIVE'"
                  :status="npc.status"
                />
              </template>
            </div>
            <dl
              v-if="facts.length"
              class="grid gap-x-6 gap-y-1 @md:grid-cols-[auto_1fr]"
            >
              <template
                v-for="fact in facts"
                :key="fact.key"
              >
                <dt class="text-[0.875rem] text-ink-2">
                  {{ fact.label }}
                </dt>
                <dd class="mb-1 @md:mb-0">
                  <ReferenceName
                    :name="fact.name"
                    :open="fact.open"
                  />
                </dd>
              </template>
            </dl>
          </div>
        </div>
        <p
          v-if="npc.summary"
          class="-mt-2 border-t border-gold-soft pt-3 font-heading text-[1.125rem] leading-snug text-heading italic"
        >
          {{ npc.summary }}
        </p>

        <section
          v-if="npc.appearance"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-appearance`"
        >
          <h3
            :id="`${sectionId}-appearance`"
            class="dialog-heading"
          >
            {{ t("npcs.dialog.appearance") }}
          </h3>
          <p class="whitespace-pre-line">
            {{ npc.appearance }}
          </p>
        </section>

        <section
          v-if="npc.view === 'FULL' && npc.voice"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-voice`"
        >
          <h3
            :id="`${sectionId}-voice`"
            class="dialog-heading"
          >
            {{ t("npcs.dialog.voice") }}
          </h3>
          <p class="whitespace-pre-line">
            {{ npc.voice }}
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
            {{ t("npcs.dialog.description") }}
          </h3>
          <SafeHtml
            v-if="npc.descriptionHtml"
            :html="npc.descriptionHtml"
          />
          <p
            v-else
            class="text-ink-2"
          >
            {{ t("npcs.dialog.noDescription") }}
          </p>
        </section>

        <section
          v-if="npc.secretHtml"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-secret`"
        >
          <h3
            :id="`${sectionId}-secret`"
            class="dialog-heading flex flex-wrap items-center gap-2"
          >
            {{ t("npcs.dialog.secret") }}
            <Badge
              v-if="npc.view === 'FULL'"
              :tone="npc.secretRevealedAt ? 'ok' : 'warn'"
              :icon="npc.secretRevealedAt ? 'ui-eye' : 'ui-lock'"
            >
              {{ npc.secretRevealedAt ? t("npcs.dialog.revealed") : t("npcs.dialog.notRevealed") }}
            </Badge>
          </h3>
          <SafeHtml :html="npc.secretHtml" />
        </section>

        <section
          v-if="relationships.length"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-relationships`"
        >
          <h3
            :id="`${sectionId}-relationships`"
            class="dialog-heading"
          >
            {{ t("npcs.dialog.relationships") }}
          </h3>
          <ul class="grid gap-2">
            <li
              v-for="relation in relationships"
              :key="relation.linkId"
              class="card-sunk px-3 py-2"
            >
              {{ relation.before }}<ReferenceName
                :name="relation.person.name"
                :open="openerOf(relation.person.assetId, 'NPC')"
              />{{ relation.after }}
            </li>
          </ul>
        </section>

        <PersonFactions
          :campaign-id="campaignId"
          :person-asset-id="npc.assetId"
        />

        <InvolvedQuests
          :campaign-id="campaignId"
          :asset-id="npc.assetId"
        />
        <InvolvedEncounters
          :campaign-id="campaignId"
          :asset-id="npc.assetId"
        />
        <InvolvedScenes
          v-if="npc.view === 'FULL'"
          :campaign-id="campaignId"
          :asset-id="npc.assetId"
        />

        <SubjectReputation
          v-if="npc.view === 'FULL'"
          :campaign-id="campaignId"
          :subject="{ assetId: npc.assetId, type: 'NPC' }"
        />

        <section
          v-if="npc.view === 'FULL' && npc.statBlock"
          class="grid gap-2"
          :aria-labelledby="`${sectionId}-statblock`"
        >
          <h3
            :id="`${sectionId}-statblock`"
            class="dialog-heading"
          >
            {{ t("npcs.dialog.statBlock") }}
          </h3>
          <StatBlockView
            :block="npc.statBlock"
            :rank="{
              label: t('npcs.dialog.level'),
              text: t('npcs.dialog.levelValue', { level: npc.level ?? 1, bonus: npc.statBlock.derived.proficiencyBonus }),
            }"
          />
        </section>

        <section
          v-if="npc.view === 'FULL' && npc.gmNotes"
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
            {{ t("npcs.dialog.gmNotes") }}
          </h3>
          <p class="whitespace-pre-line">
            {{ npc.gmNotes }}
          </p>
        </section>
      </div>
    </SkeletonSwitch>
  </div>
</template>

<style scoped>
/* Section heads of the dialog: serif in the brand colour over a fine golden rule (like places). */
.dialog-heading {
  border-bottom: 1px solid var(--color-gold-soft);
  padding-bottom: 0.25rem;
  font-family: var(--font-heading);
  font-size: 1.0625rem;
  font-weight: 700;
  color: var(--color-brand);
}
</style>
