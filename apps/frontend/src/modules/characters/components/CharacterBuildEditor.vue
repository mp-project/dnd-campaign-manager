<script setup lang="ts">
/**
 * Changes the build of a stored character over its sheet (`…/aufbau`), part by part in free order; a
 * new character is built in `CharacterWizardView`. Unanswered choices never block saving: they stay
 * "open" on the sheet; answers the server refuses come back as an error. A save sends both versions.
 */
import { useQueryClient } from "@tanstack/vue-query";
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { type RouteLocationRaw, useRouter } from "vue-router";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import EditorDrawer from "@/components/editor/EditorDrawer.vue";
import InfoNote from "@/components/page/InfoNote.vue";
import VersionConflictNote from "@/components/page/VersionConflictNote.vue";
import { ApiError } from "@/core/api/errors";
import { useErrorText } from "@/core/api/errorText";
import { campaignKey } from "@/core/api/queryClient";
import { useCampaignEdition, useCurrentCampaign } from "@/core/campaign/campaign";
import { useAppI18n, useGlossary } from "@/core/i18n";
import { useCan } from "@/core/permissions/useCan";
import { useRuleLabels } from "@/core/rules/ruleLabels";
import { useToast } from "@/core/ui/toast";
import CampaignReadOnlyNote from "@/modules/campaigns/components/CampaignReadOnlyNote.vue";
import ContentReferenceInput from "@/modules/search/components/ContentReferenceInput.vue";

import { type FullCharacter, updateCharacter } from "../api";
import { buildOf, MAX_LEVEL, totalLevel, withBackground, withSpecies } from "../build";
import { type BuildState, poolOf, useCharacterBuild } from "../characterBuild";
import { useCharacterPortraits } from "../portraits";
import BuildAbilities from "./BuildAbilities.vue";
import BuildChoices from "./BuildChoices.vue";
import BuildClasses from "./BuildClasses.vue";
import BuildFeats from "./BuildFeats.vue";
import CharacterPortrait from "./CharacterPortrait.vue";
import WizardSavingThrows from "./WizardSavingThrows.vue";
import WizardSpells from "./WizardSpells.vue";

const props = defineProps<{
  character: FullCharacter;
  closeTo: RouteLocationRaw;
  /** Where to go after saving. */
  savedTo: RouteLocationRaw;
  /** The part to open with (the sheet's "choose" links open the choices). */
  initialStep?: string;
}>();

const { t } = useAppI18n();
const { term: glossary } = useGlossary();
const rules = useRuleLabels();
const errorText = useErrorText();
const toast = useToast();
const router = useRouter();
const queryClient = useQueryClient();
const { role } = useCan();
const { campaign, campaignId } = useCurrentCampaign();
const portraitOf = useCharacterPortraits(
  campaignId,
  computed(() => [props.character.assetId]),
);
const edition = useCampaignEdition();

function stored(): BuildState {
  const build = buildOf(props.character);
  return { build, method: props.character.abilityMethod, pool: poolOf(props.character.abilityMethod, build.abilities) };
}
const builder = useCharacterBuild(
  () => campaignId.value ?? null,
  () => props.character.id,
  stored(),
);
const editedJson = () => JSON.stringify({ build: builder.build, method: builder.method });
const versions = () => ({ version: props.character.version, assetVersion: props.character.assetVersion });

/** The stored versions the build was started from; a save sends them, so changes meanwhile are a 412. */
const base = ref(versions());
/** Somebody else changed the character while this build was being edited (live, or a 412 on saving). */
const newer = ref(false);
const asked = ref(0);
const failure = ref("");
const busy = ref(false);
const saved = ref(false);
const initialJson = ref(editedJson());
/** The stored character's level: a newer version taken over (`reload`) moves it. */
const storedLevel = ref(totalLevel(buildOf(props.character)));
const unsaved = computed(() => !saved.value && editedJson() !== initialJson.value);

/** Takes the stored build as it is now; one's own changes are dropped. */
function reload(): void {
  builder.load(stored());
  initialJson.value = editedJson();
  storedLevel.value = totalLevel(builder.build);
  base.value = versions();
  newer.value = false;
}

/** Keeps one's own build and saves it over the newer version. */
async function keep(): Promise<void> {
  base.value = versions();
  storedLevel.value = totalLevel(buildOf(props.character));
  newer.value = false;
  await save();
}

watch(
  () => props.character.version,
  (version) => {
    if (version === base.value.version) return;
    if (unsaved.value) newer.value = true;
    else reload();
  },
);

const speciesTerm = computed(() => glossary("species", edition.value));
const sections = computed(() => [
  { id: "species", label: speciesTerm.value, icon: "nav-spezies" as const },
  { id: "classes", label: t("characters.wizard.classes"), icon: "nav-klassen" as const },
  { id: "background", label: t("characters.wizard.background"), icon: "nav-hintergruende" as const },
  { id: "feats", label: t("characters.wizard.feats"), icon: "nav-talente" as const },
  { id: "abilities", label: t("characters.wizard.abilities"), icon: "aktion-wuerfeln" as const },
  { id: "choices", label: t("characters.wizard.choices"), icon: "ui-check" as const },
  ...(builder.castings.length ? [{ id: "spells", label: t("characters.wizard.spells"), icon: "ui-sparkle" as const }] : []),
]);
const section = ref(props.initialStep && sections.value.some((entry) => entry.id === props.initialStep) ? props.initialStep : "species");
// "Zauber" exists only once the preview names a casting; a link to it opens it when it appears.
if (props.initialStep && section.value !== props.initialStep) {
  const stop = watch(sections, (list) => {
    if (list.some((entry) => entry.id === props.initialStep)) {
      if (section.value === "species") section.value = props.initialStep!;
      stop();
    }
  });
  onBeforeUnmount(stop);
}
const nextSection = computed(() => {
  const index = sections.value.findIndex((entry) => entry.id === section.value);
  return sections.value[index + 1] ?? null;
});

const choicesOf = (part: "species" | "classes" | "background") => builder.choices.filter((choice) => choice.path[0] === part);
const speciesId = computed({
  get: () => builder.build.species?.speciesAssetId ?? null,
  set: (value) => builder.change(withSpecies(builder.build, value)),
});
const backgroundId = computed({
  get: () => builder.build.background?.backgroundAssetId ?? null,
  set: (value) => builder.change(withBackground(builder.build, value)),
});
/** A player's stored character gains levels through the level-up on the sheet, so its build stays at its level. */
const levelCap = computed(() => (role.value === "PLAYER" ? Math.min(MAX_LEVEL, storedLevel.value) : null));

async function save(): Promise<void> {
  const id = campaignId.value;
  if (!id) return;
  failure.value = "";
  if (newer.value) {
    asked.value += 1;
    return;
  }
  if (builder.needsRoll) {
    failure.value = t("characters.wizard.rollFirst");
    section.value = "abilities";
    return;
  }
  busy.value = true;
  try {
    await updateCharacter(id, props.character.id, {
      ...(await builder.savedParts()),
      expectedVersion: base.value.version,
      expectedAssetVersion: base.value.assetVersion,
    });
    toast.show(t("characters.toast.buildSaved", { name: props.character.name }));
    saved.value = true;
    await queryClient.invalidateQueries({ queryKey: campaignKey(id, "characters") });
    await router.push(props.savedTo);
  } catch (error) {
    if (error instanceof ApiError && error.status === 412) newer.value = true;
    else failure.value = errorText(error);
  } finally {
    busy.value = false;
  }
}

const readOnly = computed(() => !!campaign.value?.readOnly);
</script>

<template>
  <EditorDrawer
    v-model="section"
    window
    :title="character.name"
    :sections="sections"
    icon="nav-charaktere"
    :save-label="t('characters.wizard.saveBuild')"
    :close-to="closeTo"
    :busy="busy"
    :unsaved="unsaved"
    :ready="!readOnly"
    @save="save"
  >
    <template
      v-if="campaignId"
      #picture
    >
      <CharacterPortrait
        :campaign-id="campaignId"
        :name="character.name"
        :cover="portraitOf(character.assetId)"
        :size="56"
        class="max-md:size-8!"
      />
    </template>
    <template #default="{ section: current }">
      <CampaignReadOnlyNote
        v-if="readOnly"
        class="mb-4"
      />
      <VersionConflictNote
        v-if="newer"
        class="mb-4"
        :busy="busy"
        :asked="asked"
        @reload="reload"
        @keep="keep"
      />
      <InfoNote
        v-if="failure"
        tone="danger"
        class="mb-4"
        announce
      >
        {{ failure }}
      </InfoNote>

      <!-- What the build comes to so far -->
      <dl
        class="mb-5 flex flex-wrap gap-x-5 gap-y-1 text-[0.875rem] text-ink-2"
        :aria-busy="builder.fetching"
      >
        <div class="flex gap-1">
          <dt>{{ t("characters.sheet.level") }}:</dt>
          <dd class="font-semibold text-ink">
            {{ totalLevel(builder.build) }}
          </dd>
        </div>
        <template v-if="builder.sheet">
          <div class="flex gap-1">
            <dt>{{ t("characters.sheet.armorClass") }}:</dt>
            <dd class="font-semibold text-ink">
              {{ builder.sheet.armorClass.value }}
            </dd>
          </div>
          <div class="flex gap-1">
            <dt>{{ t("characters.sheet.hitPoints") }}:</dt>
            <dd class="font-semibold text-ink">
              {{ builder.sheet.hitPoints.max.value }}
            </dd>
          </div>
        </template>
        <div class="flex gap-1">
          <dt>{{ t("characters.choices.openCount") }}:</dt>
          <dd class="font-semibold text-ink">
            {{ builder.open.length }}
          </dd>
        </div>
      </dl>
      <InfoNote
        v-if="builder.error"
        tone="danger"
        class="mb-4"
      >
        {{ errorText(builder.error) }}
      </InfoNote>

      <section
        v-if="current === 'species'"
        class="flex flex-col gap-4"
      >
        <FormField :label="speciesTerm">
          <template #default="{ id }">
            <ContentReferenceInput
              :id="id"
              v-model="speciesId"
              :campaign-id="campaignId ?? ''"
              :types="['SPECIES']"
              icon="nav-spezies"
            />
          </template>
        </FormField>
        <p
          v-if="builder.computed?.size"
          class="meta"
        >
          {{ rules.size(builder.computed.size) }}<template v-if="builder.computed.creatureType">
            · {{ rules.creatureType(builder.computed.creatureType) }}
          </template>
        </p>
        <BuildChoices
          :builder="builder"
          :campaign-id="campaignId ?? ''"
          :choices="choicesOf('species')"
        />
      </section>

      <section
        v-else-if="current === 'classes'"
        class="flex flex-col gap-4"
      >
        <BuildClasses
          :builder="builder"
          :campaign-id="campaignId ?? ''"
          :cap="levelCap"
        />
        <WizardSavingThrows
          v-if="builder.sheet"
          :sheet="builder.sheet"
        />
        <BuildChoices
          :builder="builder"
          :campaign-id="campaignId ?? ''"
          :choices="choicesOf('classes')"
        />
      </section>

      <section
        v-else-if="current === 'background'"
        class="flex flex-col gap-4"
      >
        <FormField :label="t('characters.wizard.background')">
          <template #default="{ id }">
            <ContentReferenceInput
              :id="id"
              v-model="backgroundId"
              :campaign-id="campaignId ?? ''"
              :types="['BACKGROUND']"
              icon="nav-hintergruende"
            />
          </template>
        </FormField>
        <BuildChoices
          :builder="builder"
          :campaign-id="campaignId ?? ''"
          :choices="choicesOf('background')"
        />
      </section>

      <section
        v-else-if="current === 'feats'"
        class="flex flex-col gap-4"
      >
        <BuildFeats
          :builder="builder"
          :campaign-id="campaignId ?? ''"
        />
      </section>

      <section
        v-else-if="current === 'abilities'"
        class="flex flex-col gap-4"
      >
        <BuildAbilities :builder="builder" />
      </section>

      <section
        v-else-if="current === 'choices'"
        class="flex flex-col gap-4"
      >
        <p class="text-[0.875rem] text-ink-2">
          {{ builder.open.length ? t("characters.wizard.choicesOpen", builder.open.length, { count: builder.open.length }) : t("characters.wizard.choicesDone") }}
        </p>
        <WizardSavingThrows
          v-if="builder.sheet"
          :sheet="builder.sheet"
        />
        <BuildChoices
          :builder="builder"
          :campaign-id="campaignId ?? ''"
          :choices="builder.choices"
        />
      </section>

      <section
        v-else-if="current === 'spells'"
        class="flex flex-col gap-8 @container"
      >
        <WizardSpells
          v-for="casting in builder.castings"
          :key="casting.classKey"
          :campaign-id="campaignId ?? ''"
          :casting="casting"
          :build="builder.build"
          @change="builder.change($event)"
        />
      </section>
    </template>
    <template #footer-extra>
      <BaseButton
        v-if="nextSection"
        variant="ghost"
        icon-right="ui-chevron-right"
        class="max-md:hidden"
        @click="section = nextSection.id"
      >
        {{ t("characters.wizard.next", { step: nextSection.label }) }}
      </BaseButton>
      <Badge
        v-else-if="builder.open.length"
        tone="warn"
        class="max-md:hidden"
      >
        {{ t("characters.wizard.choicesOpen", builder.open.length, { count: builder.open.length }) }}
      </Badge>
    </template>
  </EditorDrawer>
</template>
