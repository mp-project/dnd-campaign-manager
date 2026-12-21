# reputation (frontend module)

The group's reputation with factions, persons and places; GM/editors only, no content type.

## Page

- `/k/<campaign>/welt/ruf` (after "Monster" in "Welt"), only while the campaign's `reputation.enabled` is on.
- Opened while it is off, the page says so (the API's 404 `reputationDisabled`) and leads to the settings tab „Ruf“ (`/k/<campaign>/einstellungen/ruf`, a switch saving at once).
- Above the list the newest changes.
- A table of accounts:
  - subject with its kind;
  - `ReputationMeter`: points written out with their sign (`useReputationPoints`, "+19 Punkte", never a bare value), a bar from the middle and `ReputationTierBadge` with sign and text;
  - `ReputationTrend` of the last points only from `xl`;
  - the last change with its note, a reversal named as such.
- Filters kind and tier; sort by points (default), name, last change.
- Texts of the API's reasons in `errors.ts`.
- Queries below `campaignKey(…, "reputation")`, reloaded by realtime `reputation` and `campaign-settings`.

## Opening an account

- "Konto eröffnen" (`CreateReputationAccountDialog`) opens the new account:
  - subject via `ContentReferenceInput` over factions, persons, places, without the ones that have an account or are of another kind than `REPUTATION_LOCATION_TYPES`;
  - start points as a signed number, note;
  - the API's subject reasons show at the field.

## Account dialog

- An account opens at `…/:account` (`ReputationAccountDialog`):
  - subject opening through `useContentOpener`, meter, the trend from two points on;
  - a change with quick steps ±1/5/10, a required reason and what it leads to (cut off like the server, a tier change named; after saving a tier change is a toast);
  - every change newest first with source, note and "Zurücknehmen" asked twice; reversed ones struck through.
- Shares show as "Anteil über <Name>".
- Entries booked by a quest name it (`source.ts`, see `modules/quests`).

## Settings tab

- The settings tab „Ruf“ also chooses the share passed on to places („Weitergabe an Orte“, a segment saving at once) and lists the tiers with their ranges („Haltungsstufen“).

## In other content

- The content's own view (faction, person, place of a reputation kind; full view) and its editor (section „Ruf der Gruppe“, stored content only) show the account through `SubjectReputation`: meter, last change, link to the account, or "Konto eröffnen" for this content.
- `useReputationShown`/`useReputationAccounts`/`useReputationSection` in `modules/reputation/subject.ts`; one accounts request shared with the page.
- The faction list gets a column (from `xl`, else a tier badge with the visibility), a tier filter (incl. "Kein Ruf-Konto") and a sort by points, all only for GM/editors while the campaign keeps a reputation.
- The history panel names reputation rows as "Ruf der Gruppe" (attached rows, never the content's own).
