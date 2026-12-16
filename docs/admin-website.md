# Admin-Website: Schnittstelle

Die Admin-Website ist ein eigenes, privates Projekt mit eigenem Backend auf derselben Datenbank. Dieses Dokument
beschreibt nur, was diese App ihr bietet und was sie von ihr erwartet.

## Domänen-Kern

`@dnd/backend/kernel` (`apps/backend/src/kernel.ts`) öffnet die Domäne dieser App ohne HTTP-Routen: alle Module
verdrahtet wie in der API (`openKernel`), dazu die Tabellen (`schema`), drizzle-orm (`orm`, eine Kopie, damit
Operatoren und Tabellentypen zusammenpassen) und die Verträge der Ereignisse, die die Admin-Website schreibt.
Wer darüber schreibt, läuft durch History, Inhaltsprüfung, Referenzindex und Outbox wie die App selbst.
Anmeldung: `identityPort` und `accountPort` des Kerns (dieselbe Clerk-Instanz, dieselben Kontoregeln).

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
| `import-export.version.released` (`{ sourceKind: "PACKAGE", sourceId, versionId }`) | wenn eine Version zur gelisteten wird | `OfferContentUpdateHandler`: Update-Angebote an Kampagnen mit älterer Version |

Was zur Entscheidung gehört, ist die gelistete Version des Pakets (`listed_version_id`, `listed_at` und die
angezeigten Felder der Version: Titel, Zusammenfassung, Sprache, Tags, Edition) und der Status der Version; was
andere sehen, folgt allein daraus. Eine abgelehnte Version verliert ihre Dateien (`storage_key`, `cover_key` null,
Objekte gelöscht); eine zurückgenommene behält sie für Importe, die schon laufen.
`tests/helpers/marketplaceDecisions.ts` schreibt eine Entscheidung genauso und steht in den Tests für die
Admin-Website.

## Konten und Abos

Der Kern baut alle Module, also laufen auch ihre In-Prozess-Handler im Prozess der Admin-Website: Eine Aktion
über `history.runAction` mit `trackedUser` veröffentlicht nach dem Commit `history.user.changed`, das den
gecachten Kontostand verwirft (`AccountCache`, über Redis für alle Prozesse) und die Seiten des Kontos neu laden
lässt. `SubscriptionsModuleDependencies.service.setPlan` verwirft den gecachten Plan und veröffentlicht
`subscriptions.plan.changed` (Realtime `account`, Kampagnen über dem Limit werden schreibgeschützt, ihre
Einladungen geschlossen). Eine neue Outbox-Zeile braucht es dafür nicht.

Die Regeln der Kontoverwaltung und die Clerk-Sperre liegen in der Admin-Website. Den Verlauf von `user` zeigt nur
sie; diese App zeigt ihn niemandem (`hiddenFrom`).

## Globale Regelinhalte

Globale Inhalte (`scope` `SYSTEM`) haben hier keine Routen. Jede Regelart (Merkmale, Klassen, Unterklassen,
Spezies und Varianten, Talente, Zauber, Zauberlisten, Gegenstände, Hintergründe) meldet ihre eigenen Use Cases
beim Inhaltskern an: `AssetsModuleDependencies.service.global.writer(<Asset-Typ>)` mit `create`, `update`,
`archive`, `restore`. Befehle sind die Bodies der Kampagnenrouten der Art (bei `archive` deren Query), Ids die
Zeilen-Ids der Art; eine Variante nennt bei `create` ihre Spezies als `parentId`. Es gelten alle Regeln der Art
(Prüfungen, Referenzen, History); nur Administratoren dürfen schreiben.

## Regelwerke

`GET /ruleset` und `GET /ruleset/:rulesetId` bleiben (Kampagne anlegen). Geschrieben wird über
`RulesetModuleDependencies.writes` (`create`, `update` mit `expectedVersion`, `delete`), mit History; nur
Administratoren. Ein Regelwerk, das Kampagnen oder globale Inhalte nennen, lässt sich nicht löschen
(409 `rulesetInUse`).

## Offizielle Versionen

`ImportExportModuleDependencies.updates.release` (Regelwerk-Code, Label, Notiz, Konto des Admins) friert die
globalen Regelinhalte des Regelwerks als ZIP ein und kündigt die Version in derselben Transaktion an
(`import-export.version.released`, Update-Angebote an Kampagnen mit älterer Version); `listReleases` listet sie.
Neue Kampagnen übernehmen die neueste fertige Version.

## Durchgriff von Admins in Kampagnen

Bleibt bewusst in dieser App (Support): Admins sehen und ändern jede Kampagne, lesen ihren Verlauf und dürfen
sie endgültig löschen; private Inhalte (`hiddenFrom`, private Notizen) bleiben auch ihnen verborgen.
