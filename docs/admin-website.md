# Admin-Website: Abgrenzung und Schnittstelle

Die Admin-Website ist ein eigenes Projekt mit Zugriff auf dieselbe Datenbank (Modulplan 3.10, Entscheidung E4).
Stand 29.11.2026 (Schritt 2.11): Es gibt sie noch nicht. Die Admin-Routen bleiben in dieser App, bis die
Admin-Website sie übernimmt; erst dann werden sie hier entfernt (ein PR je Modulgruppe).

## Was in dieser App nur Admins dürfen

Bestandsaufnahme vom 29.11.2026. Diese Routen zieht die Admin-Website später an sich.

| Bereich | Routen | Riegel |
| --- | --- | --- |
| Globale Regelinhalte schreiben | `POST`, `PATCH`, `DELETE`, `POST …/restore`, `POST …/validate` unter `/features`, `/classes`, `/subclasses`, `/species` (mit Varianten), `/feats`, `/spells`, `/spell-lists`, `/items`, `/backgrounds` | dieselben Rechte wie Nutzer; `decideContentWrite` (`#core/content/writeAccess`) lässt globale Inhalte nur Admins schreiben |
| Regelwerke verwalten | `POST /ruleset`, `PATCH`/`DELETE /ruleset/:rulesetId`, `POST /ruleset/:rulesetId/validate` | `rulesets.create`, `.update`, `.delete`, `.validate` |
| Nutzer verwalten | `PATCH /users/:userId` (Status, Rolle), `DELETE /users/:userId`, Verlauf `GET /history/user/:id`, E-Mail-Suche in `GET /users?search=` | `users.update`, `users.delete`; Rollenwechsel zusätzlich `UsersService.assertActorCanManageTarget` |
| Asset-Metadaten global | `PATCH /assets/:assetId` | `assets.updateMetadata` |

Lesen globaler Inhalte (Katalog) bleibt in dieser App. Nutzerseitige Aktionen wie „Inhalt melden“ oder „zur
Prüfung einreichen“ kommen ebenfalls hierher und erzeugen Einträge, die die Admin-Website bearbeitet.

### Durchgriff von Admins in Kampagnen

Bleibt bewusst (Support direkt in der App): Admins sehen und ändern jede Kampagne, lesen ihren Verlauf und
dürfen sie endgültig löschen. Ausgenommen sind private Inhalte (`hiddenFrom`, private Notizen), auch für Admins.
Die Stellen: `ContentAccess`, `decideContentWrite`, `CampaignsService.isOwnerOrAdmin`, `campaignHistoryAccess`,
`HistoryService.passesAsAdmin`, die Rollenprüfung im Autorisierungs-Hook und `campaign:join` im Realtime-Gateway.

## Regeln für die gemeinsame Datenbank

- **Schema und Migrationen nur in diesem Repo.** Die Admin-Website migriert nie selbst. Wenn sie gebaut wird,
  schneiden wir das Drizzle-Schema als Paket (`@dnd/db-schema`) aus `apps/backend/src/core/db/schemas` heraus.
- **Inhalte über den Domänen-Kern schreiben**, nie mit rohem SQL: History (`MutationUseCase`, `scope.*`),
  Inhaltsprüfung (`verify`), Referenzindex und Freigaben müssen jede Änderung sehen. Dafür kommt der nötige Kern
  (History, Content-Kernel, Content-Typen) als Paket, sobald die Admin-Website ihn braucht. Rein administrative
  Tabellen (Moderation, Analyse) gehören der Admin-Website.
- **Konten:** Direkte Schreibzugriffe auf `users` (Status, Rolle) wirken hier erst nach dem Konto-Cache (30 s,
  `AccountCache`). Ein gesperrtes Konto muss zusätzlich bei Clerk gesperrt werden (wie
  `UsersService.applyUserUpdate`).
- Eigener DB-Benutzer für die Admin-Website mit den nötigen Rechten; jede Änderung trägt die `actorId` des Admins.

## Ereignisse über die Outbox

Was die Admin-Website ändert und diese App wissen muss, schreibt sie in derselben Transaktion als Zeile in
`event_outbox`:

| Spalte | Wert |
| --- | --- |
| `event_id` | neue UUID (v7 bevorzugt), eindeutig je Ereignis |
| `handler` | `null` (der Worker dieser App fächert auf seine Handler auf) |
| `name` | `<modul>.<entität>.<verb im Perfekt>`, z. B. `users.account.disabled` |
| `campaign_id` | Kampagne, falls das Ereignis zu einer gehört, sonst `null` |
| `actor_id` | Konto des Admins |
| `occurred_at` | Zeitpunkt der Änderung |
| `payload` | JSON mit Ids und Feldnamen, **nie Inhaltswerte** |

Der Media-Worker dieser App (`npm run media:worker`, braucht Redis) legt zu jeder solchen Zeile eine eigene
Zeile je dauerhaftem Handler an (`@EventHandler(name, { durable: true })`), markiert die gemeldete Zeile als
erledigt und verarbeitet die Handler-Zeilen über die Job-Queue mit Wiederholungen. Ein Ereignis, auf das kein
Handler wartet, wird nur als erledigt markiert.

Heute gibt es dauerhafte Handler für `auth.account.addressConfirmed`,
`campaign-invitations.invitation.created` und `campaigns.campaign.deleted`. Für Admin-Ereignisse
(Konto gesperrt, globaler Inhalt geändert, Veröffentlichung geprüft) gibt es noch keine; sie kommen mit der
Admin-Website. Wichtig: Live-Aktualisierungen und Cache-Invalidierung laufen in dieser App heute als **nicht
dauerhafte** Handler im Prozess, der die Änderung macht. Ein Ereignis aus der Admin-Website erreicht sie nicht;
dafür braucht es dann dauerhafte Gegenstücke (oder die kurzen Cache-Laufzeiten fangen es ab).
