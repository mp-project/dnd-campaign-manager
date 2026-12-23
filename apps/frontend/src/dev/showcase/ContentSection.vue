<script setup lang="ts">
import { useAppI18n } from "@/core/i18n";
import { provide, ref } from "vue";

import BaseButton from "@/components/base/BaseButton.vue";
import TextInput from "@/components/base/TextInput.vue";
import { useToast } from "@/core/ui/toast";
import ExpandableText from "@/components/content/ExpandableText.vue";
import MentionText from "@/components/content/MentionText.vue";
import LicenseFields from "@/components/content/LicenseFields.vue";
import LicenseNote from "@/components/content/LicenseNote.vue";
import LinkedPlainText from "@/components/content/LinkedPlainText.vue";
import ModalDialog from "@/components/content/ModalDialog.vue";
import PinContentButton from "@/components/content/PinContentButton.vue";
import UnsavedChangesDialog from "@/components/content/UnsavedChangesDialog.vue";
import SafeHtml from "@/components/content/SafeHtml.vue";
import StepIndicator from "@/components/content/StepIndicator.vue";
import { MENTION_OPENER, MENTION_RESOLVER, type MentionTarget } from "@/core/content/mentions";
import type { LicenseCode } from "@/core/content/license";
import { confirmExternalLink } from "@/core/ui/externalLink";

import ShowcaseComponent from "./ShowcaseComponent.vue";
import ShowcaseSection from "./ShowcaseSection.vue";
import ShowcaseVariant from "./ShowcaseVariant.vue";

const targets: Record<string, MentionTarget | null> = {
  rovan: { name: "Hauptmann Rovan", typeLabel: "Person", summary: "Wachhauptmann am Nordtor", round: true },
  mara: { name: "Mara Lichtwacht", typeLabel: "Person", summary: "Kundschafterin", round: true, gmOnly: true },
  nordtor: { name: "Grauhafen – Nordtor", typeLabel: "Ort", summary: "Stadttor im Norden", icon: "nav-orte" },
  morgenhain: null,
};
const linksHtml =
  '<p>Zu den <a href="/k/demo/notizen">Notizen</a> oder zur Regel bei ' +
  '<a href="https://www.dndbeyond.com/sources" rel="noopener noreferrer nofollow ugc" target="_blank" data-external="">D&amp;D Beyond</a>.</p>';
provide(MENTION_RESOLVER, (ref) => (ref.id in targets ? targets[ref.id] : undefined));
const opened = ref("");
provide(MENTION_OPENER, (ref) => (opened.value = `${ref.type}:${ref.id}`));

const story =
  "Die Gruppe trifft @[Hauptmann Rovan](npc:rovan) am @[Nordtor](location:nordtor). Er berichtet von Aschenwölfen im @[Morgenhain](location:morgenhain) und bittet um Hilfe. " +
  "@[Mara Lichtwacht](npc:mara) kennt einen geheimen Pfad durch die Höhle am Westpfad, verlangt dafür aber das bronzene Siegel. " +
  "Wer ihr folgt, erreicht den Wachturm auf der Rabenhöhe noch vor Einbruch der Nacht.";

const smallDialog = ref(false);
const pinned = ref(0);
const wideDialog = ref(false);
const fullDialog = ref(false);
const toast = useToast();

function showProgressToast(): void {
  const id = toast.show("Die Kampagne wird im Hintergrund exportiert.", { tone: "info", progress: 0, duration: null });
  let done = 0;
  const step = window.setInterval(() => {
    done += 0.2;
    if (done < 1) {
      toast.update(id, "Die Kampagne wird im Hintergrund exportiert.", { tone: "info", progress: done, duration: null });
      return;
    }
    window.clearInterval(step);
    toast.update(id, "Der Export der Kampagne ist fertig.", { action: { label: "Herunterladen", run: () => undefined } });
  }, 700);
}
const fullTerm = ref("");
const busyDialog = ref(false);
/** Stands in for `useLeaveGuard`, which needs a route. */
const unsavedChoice = ref("");
const unsavedGuard = {
  asking: ref(false),
  stay: () => {
    unsavedGuard.asking.value = false;
    unsavedChoice.value = "Weiter bearbeiten";
  },
  leave: async () => {
    unsavedGuard.asking.value = false;
    unsavedChoice.value = "Verworfen";
  },
};
const busyRunning = ref(false);
function runBusyDialog(): void {
  busyRunning.value = true;
  setTimeout(() => {
    busyRunning.value = false;
    busyDialog.value = false;
  }, 2000);
}
const steps = [
  { id: "file", label: "Datei bereitstellen", to: "/_bausteine#content" },
  { id: "check", label: "Prüfen", to: "/_bausteine#content" },
  { id: "import", label: "Importieren" },
];
const html =
  "<h3>Zum Kupferkrug</h3><p>Ein <strong>verrauchtes</strong> Gasthaus. <em>Mara</em> sitzt meist am Kamin.</p>" +
  "<ul><li>Bier: 4 KM</li><li>Zimmer: 5 SM</li></ul><p><a href='javascript:alert(1)'>Skript-Link</a> und <img src=x onerror=alert(1)> werden entfernt.</p>";

const { t } = useAppI18n();

const licenseCode = ref<LicenseCode | "">("CC_BY_4_0");
const licenseAttribution = ref("");
</script>

<template>
  <ShowcaseSection
    id="content"
    title="Inhalte"
  >
    <ShowcaseComponent
      name="ExpandableText"
      description="Vorschau mit Auslassung; Umschalter nur bei abgeschnittenem Text"
    >
      <ShowcaseVariant
        label="Standard (3 Zeilen)"
        wide
      >
        <ExpandableText :text="story" />
      </ShowcaseVariant>
      <ShowcaseVariant label="lines=1">
        <ExpandableText
          :text="story"
          :lines="1"
        />
      </ShowcaseVariant>
      <ShowcaseVariant label="compact (Tabellenzelle)">
        <ExpandableText
          :text="story"
          compact
        />
      </ShowcaseVariant>
      <ShowcaseVariant
        label="Kurzer Text (kein Umschalter)"
        wide
      >
        <ExpandableText text="Ein ruhiger Abend im Hafen." />
      </ShowcaseVariant>
    </ShowcaseComponent>

    <ShowcaseComponent
      name="MentionText"
      description="Marke mit Vorschaukarte, entfernt, unbekannt, kaputte Syntax"
    >
      <ShowcaseVariant
        label="Aufgelöst (Vorschau beim Darüberfahren, Klick öffnet)"
        wide
      >
        <p>
          <MentionText text="Frag @[Rovan](npc:rovan) am @[Nordtor](location:nordtor), oder @[Mara](npc:mara)." />
        </p>
        <span
          v-if="opened"
          class="meta"
        >Geöffnet: {{ opened }}</span>
      </ShowcaseVariant>
      <ShowcaseVariant label="Ziel entfernt (durchgestrichen) / unbekannt (gespeicherter Name)">
        <p><MentionText text="@[Morgenhain](location:morgenhain) · @[Schmugglerbucht](location:bucht)" /></p>
      </ShowcaseVariant>
      <ShowcaseVariant label="Kaputte Syntax bleibt Text">
        <p><MentionText text="@[Rovan](npc rovan) und @[](x:1)" /></p>
      </ShowcaseVariant>
    </ShowcaseComponent>

    <ShowcaseComponent
      name="ToastHost"
      description="Kurze Rückmeldung nach einer Aktion (useToast): unten mittig, auf Mobil über der Leiste; höflich vorgelesen; Hover/Fokus hält ihn; optional eine Aktion; Arbeit im Hintergrund als ein Toast mit Fortschritt, den update in sein Ergebnis verwandelt"
    >
      <ShowcaseVariant label="Erfolg, mit Aktion, Fehler">
        <BaseButton @click="toast.show('Einladung gesendet.')">
          Erfolg
        </BaseButton>
        <BaseButton @click="toast.show('„Notiz 02“ ist archiviert.', { action: { label: 'Rückgängig', run: () => toast.show('Wiederhergestellt.') } })">
          Mit Rückgängig
        </BaseButton>
        <BaseButton @click="toast.show('Keine Verbindung zum Server.', { tone: 'danger' })">
          Fehler
        </BaseButton>
      </ShowcaseVariant>
      <ShowcaseVariant label="Fortschritt, danach Ergebnis an derselben Stelle">
        <BaseButton @click="showProgressToast">
          Arbeit im Hintergrund
        </BaseButton>
      </ShowcaseVariant>
    </ShowcaseComponent>

    <ShowcaseComponent
      name="PinContentButton"
      description="Pfeil nach rechts oben im Kopf eines Inhaltsdialogs: heftet den Inhalt als Fenster an (der Dialog schließt); nur auf Seiten einer Kampagne sichtbar, hier daher leer"
    >
      <ShowcaseVariant label="Außerhalb einer Kampagne (unsichtbar)">
        <PinContentButton
          asset-id="00000000-0000-4000-8000-000000000000"
          asset-type="SPELL"
          @pinned="pinned++"
        />
      </ShowcaseVariant>
    </ShowcaseComponent>

    <ShowcaseComponent
      name="ModalDialog"
      description="Mobil als Bottom-Sheet (oder mit fullOnMobile ganzseitig); Esc und Klick daneben schließen (nur das oberste Overlay), Tab bleibt im Dialog, die Seite dahinter ist inert; busy hält ihn offen"
    >
      <ShowcaseVariant label="Bestätigung mit Footer">
        <BaseButton @click="smallDialog = true">
          Kampagne archivieren
        </BaseButton>
        <ModalDialog
          v-model="smallDialog"
          title="Kampagne archivieren"
          width="480px"
        >
          <p>„Die Schatten von Elaria“ wird archiviert. Spieler sehen sie danach nicht mehr.</p>
          <template #footer>
            <BaseButton @click="smallDialog = false">
              {{ t("common.actions.cancel") }}
            </BaseButton>
            <BaseButton
              variant="primary"
              @click="smallDialog = false"
            >
              {{ t("common.actions.archive") }}
            </BaseButton>
          </template>
        </ModalDialog>
      </ShowcaseVariant>
      <ShowcaseVariant label="Breit, langer Inhalt, ohne Footer">
        <BaseButton @click="wideDialog = true">
          Regeltext anzeigen
        </BaseButton>
        <ModalDialog
          v-model="wideDialog"
          title="Rettungswürfe"
          width="760px"
          close-label="Regeltext schließen"
        >
          <p
            v-for="n in 12"
            :key="n"
            class="mb-3"
          >
            Ein Rettungswurf stellt den Versuch dar, einem Zauber, einer Falle, einem Gift, einer Krankheit oder einer ähnlichen Bedrohung zu widerstehen.
          </p>
        </ModalDialog>
      </ShowcaseVariant>
      <ShowcaseVariant label="fullOnMobile: mobil ganzseitig, oben verankert, so hoch wie der Platz über der Tastatur">
        <BaseButton @click="fullDialog = true">
          Suche öffnen
        </BaseButton>
        <ModalDialog
          v-model="fullDialog"
          title="Suchen"
          width="640px"
          full-on-mobile
        >
          <TextInput
            v-model="fullTerm"
            type="search"
            icon="aktion-suchen"
            placeholder="Orte, Personen, Notizen …"
          />
          <p
            v-for="n in 15"
            :key="n"
            class="mt-3"
          >
            Treffer {{ n }}
          </p>
        </ModalDialog>
      </ShowcaseVariant>
      <ShowcaseVariant label="Busy: Aktion läuft, nichts schließt ihn">
        <BaseButton @click="busyDialog = true">
          Kampagne löschen
        </BaseButton>
        <ModalDialog
          v-model="busyDialog"
          title="Kampagne endgültig löschen"
          width="480px"
          :busy="busyRunning"
        >
          <p>Während das Löschen läuft (2 s), wirken Esc, Klick daneben und Schließen nicht.</p>
          <template #footer>
            <BaseButton
              :disabled="busyRunning"
              @click="busyDialog = false"
            >
              {{ t("common.actions.cancel") }}
            </BaseButton>
            <BaseButton
              variant="danger"
              :loading="busyRunning"
              @click="runBusyDialog"
            >
              Endgültig löschen
            </BaseButton>
          </template>
        </ModalDialog>
      </ShowcaseVariant>
    </ShowcaseComponent>

    <ShowcaseComponent
      name="UnsavedChangesDialog"
      description="Rückfrage vor dem Verlassen mit ungespeicherten Eingaben (useLeaveGuard: Drawer schließen, Tab/Notiz wechseln, Browser-Zurück)"
    >
      <ShowcaseVariant label="Standard">
        <BaseButton @click="unsavedGuard.asking.value = true">
          Editor schließen
        </BaseButton>
        <UnsavedChangesDialog :guard="unsavedGuard" />
        <p
          v-if="unsavedChoice"
          class="meta"
        >
          Gewählt: {{ unsavedChoice }}
        </p>
      </ShowcaseVariant>
    </ShowcaseComponent>

    <ShowcaseComponent
      name="StepIndicator"
      description="Erledigt (mit Link zurück), aktuell, offen; mobil nur der aktuelle Titel"
    >
      <ShowcaseVariant
        label="Am Anfang"
        wide
      >
        <StepIndicator
          :steps="steps"
          current="file"
          class="w-full"
        />
      </ShowcaseVariant>
      <ShowcaseVariant
        label="Mittendrin"
        wide
      >
        <StepIndicator
          :steps="steps"
          current="check"
          class="w-full"
        />
      </ShowcaseVariant>
      <ShowcaseVariant
        label="complete"
        wide
      >
        <StepIndicator
          :steps="steps"
          complete
          class="w-full"
        />
      </ShowcaseVariant>
    </ShowcaseComponent>

    <ShowcaseComponent
      name="SafeHtml"
      description="Server-HTML (Markdown) erneut bereinigt"
    >
      <ShowcaseVariant
        label="Inhalt mit Skript-Versuchen"
        wide
      >
        <SafeHtml :html="html" />
      </ShowcaseVariant>
      <ShowcaseVariant label="Leer / null">
        <SafeHtml :html="null" />
        <span class="meta">(nichts)</span>
      </ShowcaseVariant>
      <ShowcaseVariant
        label="Links: App-Pfad und fremde Seite"
        wide
      >
        <SafeHtml :html="linksHtml" />
      </ShowcaseVariant>
    </ShowcaseComponent>

    <ShowcaseComponent
      name="ExternalLinkDialog"
      description="Fragt vor dem Verlassen nach; volle Adresse, Domain hervorgehoben, Punycode sichtbar (eine Instanz in App.vue)"
    >
      <ShowcaseVariant label="Normale Adresse">
        <BaseButton @click="confirmExternalLink('https://www.dndbeyond.com/sources/dnd/br-2024/spells?filter=fire#fireball')">
          Link öffnen
        </BaseButton>
      </ShowcaseVariant>
      <ShowcaseVariant label="Ähnlich aussehende Domain (IDN)">
        <BaseButton @click="confirmExternalLink('https://pаypal.com/login')">
          Link öffnen
        </BaseButton>
      </ShowcaseVariant>
    </ShowcaseComponent>

    <ShowcaseComponent
      name="LicenseNote"
      description="Lizenz von Inhalten als kleiner, aufklappbarer Hinweis; beim SRD der vorgeschriebene Text"
    >
      <ShowcaseVariant
        label="Ein Inhalt aus dem SRD"
        wide
      >
        <LicenseNote :licenses="[{ code: 'SRD_5_1', attribution: null }]" />
      </ShowcaseVariant>
      <ShowcaseVariant
        label="Paket mit mehreren Lizenzen"
        wide
      >
        <LicenseNote
          :licenses="[
            { code: 'SRD_5_2_1', attribution: null, count: 24 },
            { code: 'CC_BY_4_0', attribution: 'Lea Beispiel, https://example.com/', count: 3 },
          ]"
        />
      </ShowcaseVariant>
    </ShowcaseComponent>

    <ShowcaseComponent
      name="LicenseFields"
      description="Wahl der Lizenz; die Namensnennung erscheint, wenn die Lizenz keinen festen Text hat"
    >
      <ShowcaseVariant
        label="Wahl"
        wide
      >
        <LicenseFields
          v-model:code="licenseCode"
          v-model:attribution="licenseAttribution"
          required
        />
      </ShowcaseVariant>
    </ShowcaseComponent>

    <ShowcaseComponent
      name="LinkedPlainText"
      description="Reiner Text, dessen Webadressen Links sind (mit Rückfrage vor dem Verlassen)"
    >
      <ShowcaseVariant label="Text mit Adresse">
        <LinkedPlainText text="Quelle: https://example.com/werk." />
      </ShowcaseVariant>
    </ShowcaseComponent>
  </ShowcaseSection>
</template>
