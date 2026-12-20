<script setup lang="ts">
import { computed, ref } from "vue";
import { useRoute } from "vue-router";

import Badge from "@/components/base/Badge.vue";
import BaseButton from "@/components/base/BaseButton.vue";
import FormField from "@/components/base/FormField.vue";
import IconButton from "@/components/base/IconButton.vue";
import StatusBadge from "@/components/base/StatusBadge.vue";
import TextArea from "@/components/base/TextArea.vue";
import TextInput from "@/components/base/TextInput.vue";
import ContentThumb from "@/components/data/ContentThumb.vue";
import CountMeta from "@/components/data/CountMeta.vue";
import DataTable, { type TableSort } from "@/components/data/DataTable.vue";
import GridCard from "@/components/data/GridCard.vue";
import Avatar from "@/components/base/Avatar.vue";
import HpBar from "@/components/data/HpBar.vue";
import KpiCard from "@/components/data/KpiCard.vue";
import MetaItem from "@/components/data/MetaItem.vue";
import StatTile from "@/components/data/StatTile.vue";
import UsageMeter from "@/components/data/UsageMeter.vue";
import VisibilityLabel from "@/components/data/VisibilityLabel.vue";
import ContentWindow from "@/components/content/ContentWindow.vue";
import EditorDrawer from "@/components/editor/EditorDrawer.vue";
import LinkPicker, { type LinkCandidate } from "@/components/editor/LinkPicker.vue";
import ReferenceField from "@/components/editor/ReferenceField.vue";
import ReferenceName from "@/components/content/ReferenceName.vue";
import UnavailableNote from "@/components/content/UnavailableNote.vue";
import MentionPicker from "@/components/editor/MentionPicker.vue";
import RichTextEditor from "@/components/editor/RichTextEditor.vue";
import RichTextField from "@/components/editor/RichTextField.vue";
import type { MentionItem, MentionSource } from "@/core/content/mentionSource";

import ShowcaseComponent from "./ShowcaseComponent.vue";
import ShowcaseSection from "./ShowcaseSection.vue";
import ShowcaseVariant from "./ShowcaseVariant.vue";

type Place = { id: string; name: string; type: string; status: string; documents: number; updated: string };
const places: Place[] = [
  { id: "1", name: "Grauhafen", type: "Stadt", status: "ACTIVE", documents: 12, updated: "12.11.2026" },
  { id: "2", name: "Zum Kupferkrug", type: "Taverne", status: "DRAFT", documents: 3, updated: "10.11.2026" },
  { id: "3", name: "Höhle am Westpfad", type: "Verlies", status: "ARCHIVED", documents: 1, updated: "02.11.2026" },
];
const windowOpen = ref(false);
const columns = [
  { key: "name", label: "Name", sortable: true },
  { key: "type", label: "Typ", sortable: true },
  { key: "status", label: "Status" },
  { key: "documents", label: "Dokumente", class: "text-right" },
  { key: "updated", label: "Geändert", sortable: true },
];
const selectedPlace = ref<string | null>("1");
const sort = ref<TableSort>({ key: "name", direction: "asc" });
const sorted = computed(() => {
  if (!sort.value) return places;
  const { key, direction } = sort.value;
  const factor = direction === "asc" ? 1 : -1;
  return [...places].sort((a, b) => String(a[key as keyof Place]).localeCompare(String(b[key as keyof Place])) * factor);
});

const route = useRoute();
const editorOpen = computed(() => route.query.editor === "1");
const editorSection = ref("general");
const editorBusy = ref(false);
const editorName = ref("Zum Kupferkrug");
const editorText = ref("Ein verrauchtes Gasthaus am Hafen. Mara sitzt meist am Kamin.");
const editorSections = [
  { id: "general", label: "Allgemein", icon: "ui-file" as const, description: "Name und Kurzbeschreibung" },
  { id: "story", label: "Geschichte", icon: "nav-notizen" as const, description: "Was die Spielleitung wissen muss" },
  { id: "links", label: "Verknüpfungen", mobileLabel: "Links", icon: "ui-link" as const },
];
function save(): void {
  editorBusy.value = true;
  setTimeout(() => (editorBusy.value = false), 1200);
}
const thumb = `${import.meta.env.BASE_URL}assets/deko/bergsiegel-navy.svg`;

// LinkPicker and MentionTextArea search here in fixed example content of the clickdummy.
const EXAMPLES: Array<LinkCandidate & { type: string }> = [
  { id: "rovan", type: "npc", name: "Hauptmann Rovan", detail: "Person", icon: "nav-personen" },
  { id: "nordtor", type: "location", name: "Grauhafen – Nordtor", detail: "Ort", icon: "nav-orte" },
  { id: "siegel", type: "note", name: "Rovans Siegel", detail: "Notiz", icon: "nav-notizen" },
  { id: "morgenhain", type: "location", name: "Morgenhain", detail: "Ort", icon: "nav-orte" },
];
const fits = (term: string) => EXAMPLES.filter((item) => item.name.toLowerCase().includes(term.trim().toLowerCase()));
const linkTerm = ref("ro");
const linkHits = computed(() => (linkTerm.value.trim().length >= 2 ? fits(linkTerm.value) : []));
const picked = ref<string[]>([]);
// ReferenceField over the same examples: one chosen, one whose content became unavailable.
const reference = ref<LinkCandidate | null>(EXAMPLES[0]!);
const referenceTerm = ref("");
const referenceOpen = ref(false);
const referenceHits = computed(() => fits(referenceTerm.value));
// A fixed mention source with example content, so picker and editor work without the API.
const mentionTerm = ref("");
const mentionSection = ref("all");
const mentionItems: MentionItem[] = EXAMPLES.map((item) => ({ ...item, section: item.type === "npc" ? "people" : "places" }));
const mentionSource: MentionSource = {
  term: mentionTerm,
  section: mentionSection,
  sections: computed(() => [
    { id: "all", label: "Alle", icon: "aktion-suchen" },
    { id: "people", label: "Personen", icon: "nav-personen" },
    { id: "places", label: "Orte", icon: "nav-orte" },
  ]),
  recent: computed(() => mentionItems.slice(0, 2)),
  results: computed(() =>
    mentionItems.filter(
      (item) =>
        (mentionSection.value === "all" || item.section === mentionSection.value) &&
        item.name.toLowerCase().includes(mentionTerm.value.toLowerCase()),
    ),
  ),
  searching: computed(() => false),
  select: (section) => (mentionSection.value = section),
  open: () => undefined,
  remember: () => undefined,
};
const richText = ref("Treffpunkt mit @[Hauptmann Rovan](npc:rovan) am **Nordtor**.\n\n- Siegel zeigen\n- Nach dem Weg fragen");
const pickedMention = ref("");
// RichTextField: the text as the server would render it; saving only waits a moment here.
const fieldText = ref("Die Gruppe sucht das **bronzene Siegel** im Norden.\n\n- Rabenhöhe\n- Nordtor");
const fieldHtml = ref("<p>Die Gruppe sucht das <strong>bronzene Siegel</strong> im Norden.</p><ul><li>Rabenhöhe</li><li>Nordtor</li></ul>");
async function saveField(markdown: string): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 400));
  fieldText.value = markdown;
  fieldHtml.value = `<p>${markdown.replace(/[<>&]/g, "")}</p>`;
}
</script>

<template>
  <ShowcaseSection
    id="data"
    title="Daten und Editor"
    description="Tabellen, Kacheln, Kennzahlen und die Editor-Schublade."
  >
    <ShowcaseComponent
      name="DataTable"
      description="Desktop Tabelle, mobil Datensätze; Sortierung über v-model:sort (Server), rowTo als Abkürzung"
    >
      <ShowcaseVariant
        label="Sortierbar, mit Aktionen"
        wide
      >
        <DataTable
          v-model:sort="sort"
          class="w-full"
          :columns="columns"
          :rows="sorted"
          caption="Orte"
        >
          <template #cell-name="{ row }">
            <a
              class="name-link hover:underline"
              href="#data"
            >{{ row.name }}</a>
          </template>
          <template #cell-status="{ row }">
            <StatusBadge :status="row.status" />
          </template>
          <template #actions>
            <IconButton
              icon="aktion-mehr"
              label="Weitere Aktionen"
              variant="ghost"
            />
          </template>
        </DataTable>
      </ShowcaseVariant>
      <ShowcaseVariant
        label="Auswählbar (Vorschau daneben)"
        wide
      >
        <DataTable
          class="w-full"
          :columns="columns"
          :rows="sorted"
          selectable
          :selected-id="selectedPlace"
          @select="selectedPlace = $event.id"
        />
      </ShowcaseVariant>
      <ShowcaseVariant
        label="Leer"
        wide
      >
        <DataTable
          class="w-full"
          :columns="columns"
          :rows="[]"
          empty-text="Noch keine Orte angelegt."
        />
      </ShowcaseVariant>
    </ShowcaseComponent>

    <ShowcaseComponent
      name="GridCard"
      description="Kachel der Rasteransicht: Symbol oder Bild, Badges, Metadaten, Aktionen"
    >
      <ShowcaseVariant label="Mit Symbol">
        <GridCard
          class="w-72"
          title="Zum Kupferkrug"
          description="Verrauchtes Gasthaus am Hafen"
          icon="nav-orte"
          to="/_bausteine#data"
        >
          <template #badges>
            <Badge tone="sand">
              Taverne
            </Badge>
            <StatusBadge status="DRAFT" />
          </template>
          <CountMeta
            :documents="3"
            :people="2"
            :links="5"
          />
        </GridCard>
      </ShowcaseVariant>
      <ShowcaseVariant label="Mit Bild">
        <GridCard
          class="w-72"
          title="Hauptmann Rovan"
          description="Wachhauptmann am Nordtor"
          :image="thumb"
        >
          <MetaItem
            icon="nav-orte"
            label="Aufenthaltsort"
          >
            Grauhafen – Nordtor
          </MetaItem>
        </GridCard>
      </ShowcaseVariant>
      <ShowcaseVariant label="Eigenes Bild (Slot media)">
        <GridCard
          class="w-72"
          title="Mara Lichtwacht"
          description="Archivarin der Sternwarte"
        >
          <template #media>
            <Avatar
              initials="ML"
              tone="violet"
              :size="56"
              class="shrink-0"
            />
          </template>
          <MetaItem
            icon="nav-orte"
            label="Aufenthaltsort"
          >
            Sternwarte von Elaria
          </MetaItem>
        </GridCard>
      </ShowcaseVariant>
    </ShowcaseComponent>

    <ShowcaseComponent
      name="MetaItem"
      description="Kurze Angabe mit Symbol; label benennt das Symbol für Screenreader"
    >
      <ShowcaseVariant label="Zauber">
        <MetaItem
          icon="ui-hourglass"
          label="Zeitaufwand"
        >
          1 Aktion
        </MetaItem>
        <MetaItem
          icon="ui-map"
          label="Reichweite"
        >
          18 m
        </MetaItem>
      </ShowcaseVariant>
    </ShowcaseComponent>

    <ShowcaseComponent
      name="CountMeta"
      description="Dokumente · Personen · Verknüpfungen, mit Pluraltexten für Screenreader"
    >
      <ShowcaseVariant label="Alle drei">
        <CountMeta
          :documents="12"
          :people="1"
          :links="0"
        />
      </ShowcaseVariant>
    </ShowcaseComponent>

    <ShowcaseComponent
      name="StatTile"
      description="Kennzahl ohne Karte (RK, TP, HG)"
    >
      <ShowcaseVariant label="Statblock">
        <StatTile
          label="RK"
          :value="16"
          icon="ui-shield"
        />
        <StatTile
          label="TP"
          :value="52"
          icon="ui-heart"
          hint="8W8 + 16"
        />
      </ShowcaseVariant>
    </ShowcaseComponent>

    <ShowcaseComponent
      name="KpiCard"
      description="Kennzahl mit Karte (Dashboard)"
    >
      <ShowcaseVariant label="Normal und compact">
        <KpiCard
          label="Aktive Kampagnen"
          :value="3"
          icon="nav-uebersicht"
          hint="1 davon als Spieler"
        />
        <KpiCard
          label="Offene Quests"
          :value="7"
          icon="ui-map"
          compact
        />
      </ShowcaseVariant>
    </ShowcaseComponent>

    <ShowcaseComponent
      name="VisibilityLabel"
      description="Wer Inhalte sieht; short für enge Tabellenzellen"
    >
      <ShowcaseVariant label="Lang">
        <VisibilityLabel value="all" />
        <VisibilityLabel value="selected" />
        <VisibilityLabel value="gm" />
        <VisibilityLabel value="private" />
      </ShowcaseVariant>
      <ShowcaseVariant label="short">
        <VisibilityLabel
          value="all"
          short
        />
        <VisibilityLabel
          value="gm"
          short
        />
      </ShowcaseVariant>
    </ShowcaseComponent>

    <ShowcaseComponent
      name="ContentThumb"
      description="Fotos füllend, freigestellte Bilder eingepasst auf dunklem Grund; Größe über class"
    >
      <ShowcaseVariant label="cover und contain">
        <ContentThumb
          :src="thumb"
          class="size-16"
        />
        <ContentThumb
          :src="thumb"
          contain
          class="size-16"
        />
      </ShowcaseVariant>
    </ShowcaseComponent>

    <ShowcaseComponent
      name="UsageMeter"
      description="Verbrauch eines Limits: ab 80 % Warnfarbe, am Limit rot; Texte formatiert die Seite"
    >
      <ShowcaseVariant label="Stufen">
        <div class="flex w-80 flex-col gap-4">
          <UsageMeter
            label="Speicher"
            :used="1.2"
            :limit="10"
            used-text="1,2 GB"
            limit-text="10 GB"
          />
          <UsageMeter
            label="Speicher"
            :used="8.6"
            :limit="10"
            used-text="8,6 GB"
            limit-text="10 GB"
          />
          <UsageMeter
            label="Gleichzeitige Uploads"
            :used="5"
            :limit="5"
            used-text="5"
            limit-text="5"
          />
        </div>
      </ShowcaseVariant>
    </ShowcaseComponent>

    <ShowcaseComponent
      name="HpBar"
      description="Unter 35 % rot, temporäre TP als blaues Schild; dark auf Navy"
    >
      <ShowcaseVariant label="Pergament">
        <div class="flex w-64 flex-col gap-3">
          <HpBar
            :hp="38"
            :max="52"
          />
          <HpBar
            :hp="12"
            :max="52"
          />
          <HpBar
            :hp="40"
            :max="52"
            :temp="10"
          />
        </div>
      </ShowcaseVariant>
      <ShowcaseVariant
        label="dark"
        dark
      >
        <div class="flex w-64 flex-col gap-3">
          <HpBar
            :hp="38"
            :max="52"
            dark
          />
          <HpBar
            :hp="12"
            :max="52"
            dark
          />
        </div>
      </ShowcaseVariant>
    </ShowcaseComponent>

    <ShowcaseComponent
      name="ReferenceField"
      description="Verweis auf genau einen Inhalt: zeigt den gewählten mit aktuellem Namen, warnt, wenn er nicht mehr verfügbar ist, und sucht zum Wählen"
    >
      <ShowcaseVariant label="Gewählt">
        <div class="w-80">
          <ReferenceField
            id="showcase-reference"
            v-model:open="referenceOpen"
            v-model:term="referenceTerm"
            :value="reference?.id ?? null"
            :reference="reference"
            icon="nav-personen"
            :hits="referenceHits"
            @pick="reference = $event"
            @clear="reference = null"
          />
        </div>
      </ShowcaseVariant>
      <ShowcaseVariant label="Nicht mehr verfügbar">
        <div class="w-80">
          <ReferenceField
            id="showcase-reference-gone"
            value="gone"
            :reference="null"
            warning="UNAVAILABLE"
            icon="nav-zauber"
          />
        </div>
      </ShowcaseVariant>
      <ShowcaseVariant label="Archiviert">
        <div class="w-80">
          <ReferenceField
            id="showcase-reference-archived"
            value="archived"
            :reference="{ name: 'Alter Bannspruch', detail: 'Regelwerk' }"
            warning="ARCHIVED"
            icon="nav-zauber"
          />
        </div>
      </ShowcaseVariant>
    </ShowcaseComponent>

    <ShowcaseComponent
      name="UnavailableNote"
      description="Warum ein Verweis nicht (mehr) verfügbar ist; nennt nur, was der Betrachter wissen darf"
    >
      <ShowcaseVariant label="Archiviert">
        <UnavailableNote reason="ARCHIVED" />
      </ShowcaseVariant>
      <ShowcaseVariant label="Nicht freigegeben">
        <UnavailableNote reason="NOT_RELEASED" />
      </ShowcaseVariant>
      <ShowcaseVariant label="Nicht verfügbar">
        <UnavailableNote reason="UNAVAILABLE" />
      </ShowcaseVariant>
    </ShowcaseComponent>

    <ShowcaseComponent
      name="ReferenceName"
      description="Name verknüpften Inhalts: Link, wo er sich öffnen lässt, sonst Text"
    >
      <ShowcaseVariant label="Öffnet den Inhalt">
        <ReferenceName
          name="Dunkelsicht"
          :open="() => undefined"
        />
      </ShowcaseVariant>
      <ShowcaseVariant label="Nicht lesbar">
        <ReferenceName name="Nicht verfügbarer Inhalt" />
      </ShowcaseVariant>
    </ShowcaseComponent>

    <ShowcaseComponent
      name="LinkPicker"
      description="Inhalte zum Verknüpfen suchen; die Seite sucht, Pfeiltasten und Enter wählen"
    >
      <ShowcaseVariant label="Mit Treffern">
        <div class="w-80">
          <LinkPicker
            id="showcase-link-picker"
            v-model:term="linkTerm"
            :hits="linkHits"
            @pick="picked.push($event.name)"
          />
          <p
            v-if="picked.length"
            class="meta mt-2"
          >
            {{ picked.join(", ") }}
          </p>
        </div>
      </ShowcaseVariant>
      <ShowcaseVariant label="Sucht">
        <div class="w-80">
          <LinkPicker
            id="showcase-link-picker-busy"
            term="Aschenwolf"
            searching
          />
        </div>
      </ShowcaseVariant>
    </ShowcaseComponent>

    <ShowcaseComponent
      name="RichTextEditor"
      description="Formatierter Text mit Werkzeugleiste, v-model ist Markdown; @ öffnet den MentionPicker unter der Zeile, Erwähnungen sind Chips mit Karte"
    >
      <ShowcaseVariant
        label="Mit Erwähnungen (@ tippen)"
        wide
      >
        <div class="flex w-full flex-col gap-2">
          <RichTextEditor
            id="showcase-rich-text"
            v-model="richText"
            placeholder="Was möchtest du festhalten?"
            :mentions="mentionSource"
          />
          <pre class="meta whitespace-pre-wrap">{{ richText }}</pre>
        </div>
      </ShowcaseVariant>
    </ShowcaseComponent>

    <ShowcaseComponent
      name="RichTextField"
      description="Längerer Text an Ort und Stelle: formatiert lesen, „Bearbeiten“ öffnet den Editor mit Speichern/Abbrechen"
    >
      <ShowcaseVariant
        label="Bearbeitbar"
        wide
      >
        <RichTextField
          :value="fieldText"
          :html="fieldHtml"
          editable
          label="Beschreibung"
          :save="saveField"
        />
      </ShowcaseVariant>
      <ShowcaseVariant label="Leer, nur lesen">
        <RichTextField
          :value="null"
          :html="null"
          label="Beschreibung"
          empty="Noch keine Beschreibung."
          :save="saveField"
        />
      </ShowcaseVariant>
    </ShowcaseComponent>

    <ShowcaseComponent
      name="MentionPicker"
      description="Fenster bei @: zuletzt verwendet, Bereiche links, Treffer rechts; Pfeiltasten, Enter"
    >
      <ShowcaseVariant label="Offen">
        <div class="flex flex-col gap-2">
          <MentionPicker
            id="showcase-mention-picker"
            :source="mentionSource"
            @pick="pickedMention = $event.name"
          />
          <p
            v-if="pickedMention"
            class="meta"
          >
            {{ pickedMention }}
          </p>
        </div>
      </ShowcaseVariant>
    </ShowcaseComponent>

    <ShowcaseComponent
      name="EditorDrawer"
      description="Desktop Drawer mit Abschnitten, mobil Editorseite; save wird gemeldet, die Seite schließt nach Erfolg"
    >
      <ShowcaseVariant label="Als Kindroute (?editor=1)">
        <BaseButton
          icon="aktion-bearbeiten"
          :to="{ query: { editor: '1' }, hash: '#data' }"
        >
          Ort bearbeiten
        </BaseButton>
      </ShowcaseVariant>
    </ShowcaseComponent>

    <ShowcaseComponent
      name="ContentWindow"
      description="Fenster neben einer Liste: Übersicht als erster Reiter, Bearbeiten als zweiter; bleibt beim Klick daneben offen"
    >
      <ShowcaseVariant label="Übersicht">
        <BaseButton
          icon="ui-eye"
          @click="windowOpen = true"
        >
          Ort ansehen
        </BaseButton>
      </ShowcaseVariant>
    </ShowcaseComponent>
    <ContentWindow
      v-model="windowOpen"
      title="Zum Kupferkrug"
      icon="nav-orte"
    >
      <p>Eine Taverne am Hafen von Grauhafen.</p>
    </ContentWindow>

    <EditorDrawer
      v-if="editorOpen"
      v-model="editorSection"
      title="Zum Kupferkrug"
      status="DRAFT"
      icon="nav-orte"
      :sections="editorSections"
      save-label="Ort speichern"
      :close-to="{ query: {}, hash: '#data' }"
      quote="Große Geschichten beginnen mit einem Ort."
      :busy="editorBusy"
      @save="save"
    >
      <template #default="{ section }">
        <div
          v-if="section === 'general'"
          class="flex flex-col gap-4"
        >
          <FormField
            v-slot="field"
            label="Name"
          >
            <TextInput
              :id="field.id"
              v-model="editorName"
            />
          </FormField>
        </div>
        <FormField
          v-else-if="section === 'story'"
          v-slot="field"
          label="Geschichte"
        >
          <TextArea
            :id="field.id"
            v-model="editorText"
          />
        </FormField>
        <p v-else>
          Verknüpfungen mit Personen, Orten und Quests.
        </p>
      </template>
    </EditorDrawer>
  </ShowcaseSection>
</template>
