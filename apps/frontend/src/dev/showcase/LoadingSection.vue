<script setup lang="ts">
/**
 * Loading placeholders: the `Skeleton` shapes, the one switch (`SkeletonSwitch`: no flash on fast
 * answers, minimum time once shown) and the shared templates; modules build their own
 * (`CampaignCardSkeleton`, `NoteCardSkeleton`) from the same shapes.
 */
import { ref } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import Skeleton from "@/components/base/Skeleton.vue";
import SkeletonSwitch from "@/components/base/SkeletonSwitch.vue";
import DataTable from "@/components/data/DataTable.vue";
import GridCardSkeleton from "@/components/data/GridCardSkeleton.vue";
import ListSkeleton from "@/components/data/ListSkeleton.vue";
import FormSkeleton from "@/components/page/FormSkeleton.vue";

import ShowcaseComponent from "./ShowcaseComponent.vue";
import ShowcaseSection from "./ShowcaseSection.vue";
import ShowcaseVariant from "./ShowcaseVariant.vue";

const loading = ref(false);
const fast = ref(false);
function load(ms: number, which: "slow" | "fast"): void {
  const flag = which === "slow" ? loading : fast;
  flag.value = true;
  setTimeout(() => (flag.value = false), ms);
}
const columns = [
  { key: "name", label: "Name" },
  { key: "role", label: "Rolle" },
  { key: "since", label: "Seit" },
];
const rows = [
  { id: "1", name: "Mira Sturmwind", role: "Spielerin", since: "12.10.2026" },
  { id: "2", name: "Borin Eisenfaust", role: "Editor", since: "03.11.2026" },
];
const tableLoading = ref(true);
</script>

<template>
  <ShowcaseSection
    id="loading"
    title="Laden"
    description="Platzhalter in der Form des Inhalts, gleich groß wie das Ergebnis; Schimmer steht bei reduzierter Bewegung still."
  >
    <ShowcaseComponent
      name="Skeleton"
      description="Formen text (lines), heading, block (height oder aspect), circle, chip; Ton parchment oder navy; für Screenreader verborgen"
    >
      <ShowcaseVariant
        label="Pergament"
        wide
      >
        <div class="grid w-full gap-4 md:grid-cols-2">
          <div class="flex flex-col gap-3">
            <Skeleton shape="heading" />
            <Skeleton :lines="3" />
            <div class="flex gap-2">
              <Skeleton shape="chip" />
              <Skeleton
                shape="chip"
                width="5rem"
              />
            </div>
          </div>
          <div class="flex items-start gap-3">
            <Skeleton shape="circle" />
            <Skeleton
              shape="block"
              aspect="4 / 3"
            />
          </div>
        </div>
      </ShowcaseVariant>
      <ShowcaseVariant
        label="Navy (Shell: Kampagnen-Chips, Navigation)"
        dark
        wide
      >
        <div class="flex flex-wrap items-center gap-3">
          <Skeleton
            shape="chip"
            tone="navy"
            width="15rem"
          />
          <Skeleton
            shape="chip"
            tone="navy"
            width="10rem"
          />
          <Skeleton
            shape="circle"
            tone="navy"
            size="1.375rem"
          />
          <Skeleton
            tone="navy"
            width="7rem"
          />
        </div>
      </ShowcaseVariant>
    </ShowcaseComponent>

    <ShowcaseComponent
      name="SkeletonSwitch"
      description="Die eine Hülle: loading → nach 150 ms Skeleton (mind. 300 ms), dann Inhalt; aria-busy, sagt einmal „Wird geladen“"
    >
      <ShowcaseVariant label="Langsame Antwort (1,5 s)">
        <div class="flex w-full flex-col gap-3">
          <BaseButton
            size="sm"
            @click="load(1500, 'slow')"
          >
            Laden
          </BaseButton>
          <SkeletonSwitch :loading="loading">
            <template #skeleton>
              <ListSkeleton :rows="2" />
            </template>
            <p>Mira Sturmwind und Borin Eisenfaust sind dabei.</p>
          </SkeletonSwitch>
        </div>
      </ShowcaseVariant>
      <ShowcaseVariant label="Schnelle Antwort (80 ms): kein Aufblitzen">
        <div class="flex w-full flex-col gap-3">
          <BaseButton
            size="sm"
            @click="load(80, 'fast')"
          >
            Laden
          </BaseButton>
          <SkeletonSwitch :loading="fast">
            <template #skeleton>
              <ListSkeleton :rows="2" />
            </template>
            <p>Sofort da.</p>
          </SkeletonSwitch>
        </div>
      </ShowcaseVariant>
    </ShowcaseComponent>

    <ShowcaseComponent
      name="FormSkeleton"
      description="Formularseite oder Editor: Feldpaare, optional hohes Textfeld, Fußzeile; bare im Drawer"
    >
      <ShowcaseVariant
        label="Mit Textfeld und Fußzeile"
        wide
      >
        <FormSkeleton
          class="w-full"
          textarea
        />
      </ShowcaseVariant>
    </ShowcaseComponent>

    <ShowcaseComponent
      name="GridCardSkeleton"
      description="Eine Kachel der Rasteransicht"
    >
      <ShowcaseVariant
        label="Drei Kacheln"
        wide
      >
        <div class="grid w-full gap-3 md:grid-cols-3">
          <GridCardSkeleton
            v-for="index in 3"
            :key="index"
          />
        </div>
      </ShowcaseVariant>
    </ShowcaseComponent>

    <ShowcaseComponent
      name="ListSkeleton"
      description="Personen- oder Eintragsliste: Avatar, zwei Zeilen, Chip (abschaltbar)"
    >
      <ShowcaseVariant
        label="Mit Avatar und Chip"
        wide
      >
        <ListSkeleton class="w-full" />
      </ShowcaseVariant>
    </ShowcaseComponent>

    <ShowcaseComponent
      name="DataTable"
      description="loading: Kopf bleibt, Platzhalterzeilen (skeletonRows)"
    >
      <ShowcaseVariant
        label="Lädt / geladen"
        wide
      >
        <div class="flex w-full flex-col gap-3">
          <BaseButton
            size="sm"
            @click="tableLoading = !tableLoading"
          >
            Umschalten
          </BaseButton>
          <DataTable
            :columns="columns"
            :rows="rows"
            :loading="tableLoading"
            :skeleton-rows="3"
          />
        </div>
      </ShowcaseVariant>
    </ShowcaseComponent>
  </ShowcaseSection>
</template>
