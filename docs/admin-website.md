# Admin-Website: Schnittstelle

Die Admin-Website ist ein eigenes, privates Projekt mit eigenem Backend auf derselben Datenbank. Dieses Dokument
beschreibt nur, was diese App ihr bietet und was sie von ihr erwartet.

## Domänen-Kern

`@dnd/backend/kernel` (`apps/backend/src/kernel.ts`) öffnet die Domäne dieser App ohne HTTP-Routen: alle Module
verdrahtet wie in der API (`openKernel`), dazu die Tabellen (`schema`), drizzle-orm (`orm`, eine Kopie, damit
Operatoren und Tabellentypen zusammenpassen) und die Verträge der Ereignisse, die die Admin-Website schreibt.
Wer darüber schreibt, läuft durch History, Inhaltsprüfung, Referenzindex und Outbox wie die App selbst.
`@dnd/backend/tables` (`src/kernelTables.ts`) gibt die Spaltenbauer derselben drizzle-orm-Kopie (`pgCore`) für die
eigenen Tabellen im Schema `admin`, ohne die App zu verdrahten (drizzle-kit liest sie).
Anmeldung: `identityPort` und `accountPort` des Kerns (dieselbe Clerk-Instanz, dieselben Kontoregeln).

**Als Paket:** Der Deploy-Workflow veröffentlicht den Kern mit jedem Release als `@mp-project/questaria-kernel`
(GitHub Packages, Version `0.1.<Lauf>`, `gitHead` = Release; Job `kernel`, `npm run kernel:pack`). Das Paket ist
das gebaute `dist` mit denselben `exports`; `#core/*` und `#src/*` zeigen in `dist`. Die Admin-Website
installiert es unter dem Namen `@dnd/backend` und wählt die Version des laufenden Release, weil die Tabellen
des Kerns das migrierte Schema sind. **Was `kernel.ts` exportiert, ist eine öffentliche Schnittstelle**:
Änderungen daran brauchen eine passende Admin-Version.

## Regeln für die gemeinsame Datenbank

- **Das Schema `public` migriert nur diese App.** Tabellen nur der Admin-Website liegen im Schema `admin` mit
  eigenen Migrationen.
- **Inhalte über den Kern schreiben** (Use Cases und Services der Module), nie mit rohem SQL: History,
  Inhaltsprüfung, Referenzindex und Freigaben müssen jede Änderung sehen.
- **Ungetrackte Tabellen** (z. B. die des Marktplatzes) schreibt die Admin-Website direkt, in einer Transaktion
  zusammen mit dem Ereignis, das diese App informiert (unten).
- **Konten** schreibt nur die Admin-Website, und nur über die History mit `trackedUser` (Aktionen
  `USER_ACTIONS`), siehe unten.
- **Dieselben Dienste wie die App:** die Admin-Website braucht dasselbe `REDIS_URL` (Konto-Cache, Realtime) und
  dieselben Clerk-Schlüssel.

## Ereignisse über die Outbox

Was die Admin-Website ändert und diese App wissen muss, schreibt sie in derselben Transaktion mit
`container.ports.eventBus.record(tx, events)` in `event_outbox`. Der Worker dieser App verteilt es an dauerhafte
Handler (`@EventHandler(name, { durable: true })`, idempotent je Ereignis-Id). Payloads tragen Ids und Feldnamen,
nie Inhaltswerte; `actorId` ist das Konto des Admins.

| Ereignis | Wann | Was hier folgt |
| --- | --- | --- |
| `marketplace.package.decided` (`{ packageId, versionId, news }`, `news` `approved`/`rejected`/`revoked`/`locked`/`unlocked`) | nach einer Entscheidung über eine Version (`versionId`) oder einer Sperre (`versionId` null), in derselben Transaktion wie Status, Grund und Listung bzw. Sperre | `InformPackageAuthorHandler`: Marktplatzseiten der Autorin laden neu; außer bei `unlocked` Brief, Push und Mail mit dem Grund aus der Version bzw. `lock_reason` |
| `users.account.locked` (`{ userId }`) / `users.account.unlocked` (`{ userId, expired }`) | nach einer Sperre bzw. Entsperrung, in derselben Aktion wie Status und Sperrfelder | `InformLockedAccountHandler`: Mail an das Konto (Sperre mit Begründung nach Art. 17 DSA bzw. „wieder frei“), nur an bestätigte Adressen, kein Brief |
| `marketplace.report.decided` (`{ reportId, decision, note }`, `decision` `NO_ACTION`/`ACTION_TAKEN`) | nach der Entscheidung über eine Meldung, in derselben Transaktion wie `decision` und `resolved_at` | `InformReporterHandler`: Brief an den Meldenden mit Entscheidung, Anmerkung und Hinweis auf Widerspruch und Rechtsweg (kein Push, keine Mail) |
| `import-export.version.released` (`{ sourceKind: "PACKAGE", sourceId, versionId }`) | wenn eine Version zur gelisteten wird | `OfferContentUpdateHandler`: Update-Angebote an Kampagnen mit älterer Version |
| `notifications.adminMessage.sent` (`{ notificationId }`) | mit dem Brief einer Team-Nachricht (`NotificationsModuleDependencies.service.writeAdminLetter`, Ereignis-Id = Quelle des Briefs) | `AnnounceAdminMessageHandler`: Realtime und Push (Einstellung `adminMessages`) |

Was zur Entscheidung gehört, ist die gelistete Version des Pakets (`listed_version_id`, `listed_at` und die
angezeigten Felder der Version: Titel, Zusammenfassung, Sprache, Tags, Edition) und der Status der Version; was
andere sehen, folgt allein daraus. Eine abgelehnte Version verliert ihre Dateien (`storage_key`, `cover_key` null,
Objekte gelöscht); eine zurückgenommene behält sie für Importe, die schon laufen.
`tests/helpers/marketplaceDecisions.ts` schreibt eine Entscheidung genauso und steht in den Tests für die
Admin-Website.

## Nachrichten an Konten

Team-Nachrichten sind Briefe der Art `ADMIN_MESSAGE` (Betreff und Text als `params`, in der App von „Questaria-Team“
mit dem Hinweis, dass das Team nie nach Passwörtern oder persönlichen Daten fragt). Die Admin-Website schreibt den
Brief über den Kern und protokolliert die Nachricht in ihrer eigenen Tabelle; den Zustand des Briefs (gelesen,
archiviert, gelöscht) liest sie aus `notifications`. Einen ungelesenen Brief nimmt sie mit
`withdrawUnreadAdminLetter` zurück und meldet ihn nach dem Commit mit `withdrawn`. Mails schickt sie selbst über
`container.ports.emailPort` im Layout der App (`renderAdminMessageEmail`, `renderSignInLinkEmail` aus dem Kern);
einmalige Anmeldelinks erzeugt `identityPort.createSignInToken` (Clerk-Anmeldetoken), die Anmeldeseite der App
nimmt sie als `/login?__clerk_ticket=…` an.

## Saisonale Deko

`seasonal_theme_settings` (Modul `seasonal-themes`, höchstens eine Zeile) schreibt nur die Admin-Website, über
`SeasonalThemesModuleDependencies.service.setTheme({ theme, mode, startsAt, endsAt }, adminId)` (Modus `OFF`, `ON`
oder `WINDOW` mit Beginn vor Ende; sonst `ValidationError`) im Log-Kontext des Admins; `findSetting` liest den
gespeicherten Stand. Die Seite „Saisonale Deko“ nimmt ein Zeitfenster als ganze Tage nach Berliner Zeit
(beide eingeschlossen) und rechnet sie in `startsAt`/`endsAt` um. Die App verwirft ihren Cache sofort; offene Seiten sehen die Änderung beim Neuladen oder beim nächsten Fokus.
Eine Outbox-Zeile braucht es nicht.

## Meldungen aus der App

`feedback_reports` (Modul `feedback`) hält Fehlermeldungen, Feedback und Hilfeanfragen angemeldeter Konten. Diese
App legt sie an (dazu das Bildschirmfoto im Speicher unter `feedback/…`) und räumt sie auf: Bild und Protokoll nach
90 Tagen, die Meldung nach einem Jahr. Danach schreibt nur die Admin-Website, direkt und in einer Transaktion mit
`notifyAdminChange({ resource: "feedback", reportId })`: `status`, mit `DONE` auch `resolved_at` und `resolved_by`.
Antworten sind Team-Nachrichten (oben). Eine neue Meldung kündigt derselbe Kanal an, dazu eine kurze Mail ohne
Bild und Protokoll an `CONTACT_EMAIL_TO`.

## Konten und Abos

Der Kern baut alle Module, also laufen auch ihre In-Prozess-Handler im Prozess der Admin-Website: Eine Aktion
über `history.runAction` mit `trackedUser` veröffentlicht nach dem Commit `history.user.changed`, das den
gecachten Kontostand verwirft (`AccountCache`, über Redis für alle Prozesse) und die Seiten des Kontos neu laden
lässt. `SubscriptionsModuleDependencies.service.setPlan` verwirft den gecachten Plan und veröffentlicht
`subscriptions.plan.changed` (Realtime `account`, Kampagnen über dem Limit werden schreibgeschützt, ihre
Einladungen geschlossen). Eine neue Outbox-Zeile braucht es dafür nicht.

Löschen und Aufbewahren schreibt die Admin-Website ebenso über `trackedUser` (Aktionen `user.requestDeletion`:
`deletion_requested_at` und `DISABLED`, danach `realtime.disconnectUser`; `user.retain`: `retain_until` höchstens
drei Jahre voraus und `retain_reason`). Gelöscht wird nur in dieser App, durch ihren stündlichen Lauf
`accounts.deletion` (`apps/backend/src/modules/account-deletion/CLAUDE.md`); ein gelöschtes Konto (`deleted_at`)
ändert die Admin-Website nicht mehr.

Die Regeln der Kontoverwaltung und die Clerk-Sperre liegen in der Admin-Website. Den Verlauf von `user` zeigt nur
sie; diese App zeigt ihn niemandem (`hiddenFrom`).

Eine Sperre (`user.lock`, Status `LOCKED`) braucht `locked_until` (null: dauerhaft, sonst mindestens 90 Tage
voraus), `lock_reason`, `lock_ground` (`TERMS`/`LAW`) und `lock_reported`; in derselben Aktion
`users.account.locked`. Entsperren (`user.unlock`) leert die vier Felder und meldet `users.account.unlocked`. Der
stündliche Lauf `accounts.locks` dieser App hebt abgelaufene Sperren selbst auf (`user.unlock`, Akteur `system`,
danach Clerk).

Der Verlauf eines Kontos in der Admin-Website zeigt, was das Konto getan hat. Er liest direkt aus diesen Tabellen:
- `account_sign_ins`: eine Zeile je neuer Sitzung (`AccountService.noteSignIn`, 180 Tage).
- `entity_change_events` nach `actor_id`, eine Zeile je Aktion (Index `entity_change_events_actor_idx`).
- Einladungen, Marktplatz-Versionen, Meldungen und Übernahmen.
- Exporte und Importe sowie Antworten auf Sessions.
- Dazu die Änderungen von Admins am Konto.
Eine Aktion der Historie klappt ihre Felder mit Vorher und Nachher auf (der vorige Wert ist der Eintrag desselben Felds davor). Notizen, die privat sind oder deren Verlauf nur ihrem Autor gehört (`history_owner_id`), zeigt sie mit allem, was an ihnen hängt, ohne Werte, wie die App sie auch Admins verbirgt. Benennt eine dieser Tabellen ihre Spalten um, muss die Admin-Website mitziehen.

Ob ein Konto gerade online ist, liest die Admin-Website über `container.ports.presence` (Kern-Export
`PresencePort`, `isOnline`): Das Realtime-Gateway notiert verbundene Konten in Redis (`realtime:presence`),
online heißt eine offene App in den letzten 90 s. Ohne Redis gilt niemand als online.

## Offizielle Inhalte

Regelwerke, Werkbänke und offizielle Versionen pflegen Administratoren in dieser App (Modul `official`,
`/offiziell`); die Admin-Website schreibt dort nichts. Eine Werkbank ist eine Kampagne (`kind` `WORKBENCH`) des
Systemkontos (`system_role` `SYSTEM`), in der alle Administratoren die offiziellen Regelinhalte und Monster
pflegen. Freigegebene Versionen teilen ihre Dateien (`media_files.scope` `SYSTEM`, Schlüssel `official/media/…`):
die Admin-Website löscht weder diese noch Werkbänke.

## Marktplatz: Kennzeichen „Offiziell“

`marketplace_packages.official` markiert ein öffentliches Paket als offiziell (nur Kennzeichen: Abzeichen, Filter,
Herkunft in der App); die Admin-Website setzt es direkt. Pakete aus einer Werkbank (`from_workbench`) sind immer
offiziell, brauchen keine Prüfung und lassen sich nicht abwählen.

## Marktplatz: Inhalte einer Version prüfen

`ImportExportModuleDependencies.packages.inspect(storageKey)` liest die Datei einer Version so, wie ihr Import sie
liest: jeder Inhalt mit dem, was seine Felder nennen (`references` mit Pfad), seinen Erwähnungen (`mentions`), dazu
die Verknüpfungen zwischen Inhalten des Pakets (`links`), die nur beschriebenen offiziellen Inhalte (`official`),
jede Datendatei mit jedem Datensatz, wie er geschrieben ist (`files`: auch Einstellungen, Story-Merker, Positionen,
Statblöcke), die Kampagne des Manifests und jede Datei der ZIP (`media`). Was weder im Paket noch offiziell ist,
zeigt ins Leere. `packages.open(storageKey)` öffnet die Datei für ihre Bilder und Musik (der Aufrufer schließt sie).
Versionsdateien ändern sich nie; die Admin-Website darf beides zwischenspeichern. Dateien eines Pakets zeigt sie nur
als Bild- oder Audiotyp im Browser, alles andere nur als Download, nie ausführbar.

## Durchgriff von Admins in Kampagnen

Bleibt bewusst in dieser App (Support): Admins sehen und ändern jede Kampagne, lesen ihren Verlauf und dürfen
sie endgültig löschen; private Inhalte (`hiddenFrom`, private Notizen) bleiben auch ihnen verborgen.

**Support-Ansicht.** Ein Admin, der nicht Mitglied ist, öffnet eine Kampagne (außer Werkbänken) nur lesend:
die Kampagne antwortet `readOnly: "SUPPORT"`, schreibende Anfragen auf `:campaignId`-Routen und Rückgängig/
Wiederherstellen im Verlauf sind 409 `campaignReadOnly` (`assertSupportWritable`, `#core/campaign/campaignWrites`).
„Bearbeiten erlauben“ (Chip „Support-Ansicht“ in der Kopfleiste) schaltet sie für den Tab frei: das Frontend
nennt die freigeschalteten Kampagnen im Header `x-support-edit` (`sessionStorage`, nur für Systemadmins
ausgewertet, `#core/campaign/supportView`). Jeder Besuch wird höchstens einmal pro Stunde je Admin, Kampagne und
Modus in `campaign_support_accesses` vermerkt und als Sicherheitsereignis `campaign.supportOpened` geloggt;
keine Zustimmung des Nutzers. Die Admin-Website verlinkt nur Kampagnen, die das Konto leitet oder bearbeitet
(„In der App öffnen“, `VITE_APP_URL`), zeigt je Kampagne den letzten Besuch und die Besuche in der Aktivität
(beim Admin unter „Als Admin“, beim Konto unter „Durch Admins“).

## Speicherübersicht

Die Seite „Speicher“ der Admin-Website liest nur: Belegung je Konto nach derselben Regel wie `MediaQuotaService`
(ein Test dort vergleicht sie mit `entitlements.usageOf`), zugesicherten Platz aus `entitlementsOf`. Einmal täglich
und auf Knopfdruck listet sie den ganzen Bucket (`storagePort.listObjects`) und gleicht ihn mit den Schlüsseln der
App-Tabellen ab. **Eine neue Tabelle oder Spalte mit Objektschlüsseln und ein neues Schlüssel-Präfix** gehören dort
in `StorageMeasurement` (`namedKeys`, `PREFIXES`), sonst zählen die Dateien als „ohne Eintrag“ bzw. „Sonstiges“.

## Live-Aktualisierung

Schreibvorgänge, die die Prüfung betreffen, melden sich auf dem PostgreSQL-Kanal `admin_changes` (`notifyAdminChange`
im Kern, im Commit zugestellt, nichts bei Rollback): in der App das Einreichen einer Version, ihr Build (fertig
oder fehlgeschlagen), Meldungen und das Zurückziehen eines Pakets; in der Admin-Website jede Entscheidung, Sperre,
das Offiziell-Kennzeichen und erledigte Meldungen. Die Nachricht nennt nur `{ resource: "marketplace", packageId }`.
Für die Aktivität eines Kontos meldet die App `{ resource: "account", accountIds, campaignIds }`
(`notifyAccountActivity`): jede Aktion des Verlaufs (Handelnder, geänderte Konten, im Support geänderte Kampagnen),
Anmeldungen, Einladungen, Session-Antworten, Exporte und Importe.
Die Admin-Website hört mit `AdminChangeListener` (eine Pool-Verbindung, verbindet sich nach Verlust neu und meldet
dann „alles“) und reicht es als Server-Sent Events (`GET /admin/v1/changes`) an ihre offenen Seiten weiter, die
neu laden. Ein neuer Schreibweg, den die Prüfung zeigt, ruft `notifyAdminChange` in seiner Transaktion auf.
