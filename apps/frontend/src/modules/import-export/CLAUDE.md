# import-export (frontend module)

Exports of a campaign, imports of content and of whole campaigns, content updates and the origin of taken-over content. No list page of its own: it lives in the settings tab „Daten“, in an import drawer below the content lists, and on the dashboard.

## Settings tab „Daten“

- `/k/<campaign>/einstellungen/daten` (route in `campaign-settings`). Editors see only this tab, reached through the search palette's "Kampagne exportieren"; players get the player view.
- Export card (`importExport.export`): "Medien einschließen"; "Was der Export enthält" from `…/exports/preview`, grouped by `EXPORT_AREAS` (`model.ts`, the backend's data file names).
- The export card shows the running export's progress below its button (`ExportProgress`, also in the list). The exports of the last week: live progress (realtime `exports`), size, who, until when, download (`downloadCampaignExport`: signed link, else the file through the API), retry of failed ones, delete after asking.
- Below them the imports of the last week (`ImportsCard`): kind, file, who, status, result in short; "Öffnen"/"Weiter" opens the import in its list's drawer; delete when not checking or writing.
- The imports card starts „Inhalte importieren“ (`importRoute("content")` below `campaign-settings-data`): every kind of one file; the check step then filters by kind and names each entry's kind.
- In a workbench or the official library administrators also get „Datensatz einspielen“ (drawer `campaign-settings-data-dataset`, `…/daten/datensatz`, `importRoute("dataset")`; kinds name their drawer through `importRouteName`): file step without guide, check step `DatasetSummary` (new, written again, kept with reason and fields, refused, notes) with the checkbox to overwrite what was changed or deleted here, write step the same summary of what was done.
- Reasons `exportRunning`/`exportNotReady`/`importRunning`/`importNotChecked`/`noOfficialContent` in `errors.ts`.

## Ready notes

- An export or import the tab asked for is remembered in `sessionStorage`. `ReadyWatcher` (shell `surface` part, woken by realtime `exports`/`imports` through `exportsChanged`/`importsChanged`, and at once by `rememberPendingExport`) shows a toast wherever the person is: for an export one toast from the start, with its progress (`progress`, kept while running), which `update` turns into "Herunterladen" or the failure (closed while running, only the end comes back); "Ansehen" (the import's result) for an import; none while that import's drawer is open.
- For a whole campaign it tells „ist importiert“ with „Öffnen“ (or that it failed and the campaign was deleted).
- An import that failed, or left entries out or took them with notes (`importProblems`), offers „Details“ instead and stays longer: `ImportDetailsDialog` (`openImportDetails`) lists them over any page. For whole campaigns, which have no drawer, the dashboard's `CampaignImportsCard` keeps it until „Ausblenden“ or a week later.

## Import drawer

- Imports start at the eleven lists of the importable kinds (`IMPORT_KINDS` in `model.ts`): the header menu "Übernehmen" › "Importieren …" (`useImportMenu`, GM/editors of a writable campaign) opens the drawer `…/importieren` (`importRoute(contentType)`, a child route `<list>-import`).
- A module can add ways of its own below „Importieren …“ (`useImportMenu(kind, more)`; persons: from the PDF sheet).
- The same menu starts with „Aus dem Regelwerk …“ on the lists of rule content and monsters (`OFFICIAL_KINDS`, classes and species included, which no file brings alone): `useOfficialContent` takes over that kind of the ruleset's official content and opens the import in the Daten tab's drawer. „Einzelne aus dem Regelwerk …“ opens `OfficialPickDialog` (`openOfficialPick`, shell surface): the kind's official content by name, what the campaign holds marked, the chosen pieces taken over the same way. `ContentUpdatesCard` takes over all of it, or „Fehlende nachladen“.
- `ImportDrawerPage` in an `EditorDrawer` with its own `footer` slot; `?import=<id>` holds the import. Steps:
  - Datei (`ImportFileStep`): ZIP/JSON dropped or chosen, the kind's template downloaded, an open import of the campaign opened or discarded. `uploadCampaignImport` announces, sends the parts, completes and drops the import on failure.
  - Prüfen (`ImportCheckStep`): counts, default for duplicates, a choice per entry (new ones created or left out, duplicates default/skip/overwrite/copy), notes per entry, filter.
  - Importieren (`ImportWriteStep`): live progress, outcome per kind, entries not taken over with the content's reason, entries taken over with notes; a failed import names its `failure`.
  - A `PAUSED` import (its write cut off more often than it starts again by itself) says so in the write step; the footer offers „Verwerfen“ and „Weitermachen“ (`resumeCampaignImport`, 409 `importNotPaused`). The Daten tab's list offers „Weiter“ for it.

## Import guide

- The file step carries `ImportGuidePanel` (from `importGuide.json`, `guide.ts`): the example (the kind's records or the whole adventure), its fields in a dialog (`ImportFieldList`), „KI-Anweisung kopieren“ (`importInstruction`: Markdown with format, rules, the campaign's edition, per kind references, schema and example).
- `ImportFormatInfo` (the „i“ in the guide panel's head and in `ImportCampaignDialog`'s head, scope kind / `content` / `campaign`): a dialog on the file's structure and „Anleitung und Struktur herunterladen (ZIP)“, built in the browser (`formatPackage.ts`: `README.md` with structure and the AI instruction, `schema/<kind>.schema.json`, `examples/<kind>.json`, `media-files` schema and `example-with-picture.zip`, for `content` and `campaign` also the example adventure and everything only a whole campaign brings: every data file's schema, `examples/example-campaign.zip` and the same unpacked under `campaign/`; `zip.ts` stores without compression, no library). Everything comes from `importGuide.json`, so the download follows the code.
- Whole campaign (`ImportCampaignGuide` in that dialog and on `/importformat`, `campaignGuide.ts`): how storyline, scenes and canvas belong together with pieces of the example, every data file with its fields (`ImportFieldList` `campaign`), the example campaign to download. Files and example come from the guide's `campaign`; a new file needs a text in `formatInfo.campaignFiles` (a unit test checks it).
- Pictures (`ImportMediaGuide` in that dialog and on `/importformat`, `mediaExample.ts`): only a ZIP file brings them (`manifest.json`, `data/media-files.json`, `data/<kind>.json`, `media/…`), the schema and example come from the guide's `media`; the AI instruction leaves them out.
- Public page `/importformat` (`ImportFormatView`, prerendered, no API): steps, the instruction asking for the edition, example adventure, per kind its fields, example and schema.

## Whole campaign from an export (dashboard)

- „Aus Export importieren“ beside „Kampagne erstellen“ (`importExport.importCampaign`) opens `ImportCampaignDialog`: file, the worker's check, what the export holds by area, name and ruleset preselected from the export (`rulesetFor`: code and edition, else the edition), a note when another ruleset is chosen. Confirming closes it; the campaign is on the dashboard at once with the badge „Wird importiert“.
- `CampaignImportsCard` above the campaigns lists the account's open ones (checked: „Weiter“/„Verwerfen“, building with progress, paused: „Weitermachen“ (`resumeOwnCampaignImport`)/„Verwerfen“, failed with its reason) and reloads the campaigns when a build ends.
- `CampaignReadOnlyNote` and the general 409 text name `IMPORTING`.

## Updates (8.2d-3)

- The Daten tab's `ContentUpdatesCard` (above the imports) lists the campaign's installs (`GET …/content-updates`: official content per ruleset, marketplace packages; version held, a newer one with its note).
- "Aktualisieren" (`importExport.import`, writable campaign) starts the update import and opens it in the drawer (content type `update` in `IMPORT_KINDS`/`MIXED_IMPORTS`); the `CONTENT_UPDATE` letter (`ContentUpdateLetter`) shows how many entries are new, changed and dropped with the version's note (letters without these params skip it) and leads there.
- For an update the check step compares (`preview.update`):
  - from/to; counts new / changed in the package / changed here / unchanged, with filters for them;
  - per entry the package's changed fields and the campaign's own changes (`localChanges`, field names through `historyFieldKey`);
  - each entry's default action is the API's `suggested` ("Vorschlag (…)");
  - `preview.dropped` as content no longer in the package (it stays; archiving is up to the list).

## Origin of taken-over content

- `POST …/content-origins`, `contentOriginsQuery` per batch of 100, `useContentOrigins` (lists). Windows of one content read origin, licence and languages from its frame (`modules/content-frame`); saves write there with `keepContentLicense`.
- `ContentOriginNote` at the top of every content dialog of the twelve packageable kinds and of peeks: source with version, "In der Kampagne geändert" for game masters/editors.
- `OriginBadge` beside the name in their lists: "Offiziell"/"Paket", "· geändert", the full text as title.

## Translations as a file

- `TranslationFileDialog`, opened from anywhere with `openTranslationFile` (shell surface `ImportExportSurface`): from a list's menu „Übernehmen“ (its kind), the Daten tab (everything) and the translation dialog (this content only, whatever ids the file holds).
- `translationFile.ts`: format `questaria.translations` (per content each `path` with `original` and `translation`, instructions for an AI), reading (tolerates a Markdown code fence), portions of 25 contents sent one after the other, waiting on 429. No worker, nothing stored: the dialog must stay open, what was written stays.
- Import checks first (`apply: false`), then writes only entries that change something. Texts whose original changed since the export only with „Auch Texte übernehmen …“.

## Licence of content

- `ContentLicenseNote` stands below the body in every content dialog and the peek: the foldable `LicenseNote`, and for whoever may edit the content stating or changing it (`ContentLicenseDialog`). Codes and helpers in `@/core/content/license`, texts in `common.license` (the SRD's attribution is prescribed word for word: never reword it).
- `ContentLanguageToggle` (globe) in the head of content dialogs, peeks and pinned windows switches the shown language while this content is translated; `ContentTranslationButton` in the head of editors opens `ContentTranslationDialog` (original left, translation right, own pictures via `TranslatedPictures`). **A new content dialog or editor adds them** (`actions` slot of `ModalDialog`/`EditorDrawer`). `ContentLicenseNote` states the original language (`ContentLanguageField`), without which nothing can be translated.
- **Whatever is sent back must be loaded as the original**: editors, inline edits and drag-and-drop read through `originalApi` (`getFull…`, `editable…Query`), never a query of the shown language, else a translation would overwrite the original.
- The rulebook (`ruleset`) shows the SRD note of its edition.
