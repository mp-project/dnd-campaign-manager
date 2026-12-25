# official (frontend module)

Official content for administrators: account area, nav „Offizielle Inhalte“ with `official.manage`, nginx app area `/offiziell`. Tabs with the tab's primary action in the header.

## Tabs

- „Inhalte“ `/offiziell`: the official library („Bibliothek einrichten“/„Bibliothek öffnen“); below „Grundpaket je Regelwerk“, each ruleset's workbench („Werkbank einrichten“/„Werkbank öffnen“, newest version).
- „Kampagnen“ `/offiziell/kampagnen`: official campaigns (open, publish as a whole campaign); drawer `…/neu`.
- „Pakete“ `/offiziell/pakete`: official packages through `OwnPackageCard`, whose default slot holds the switch „Beim Anlegen anbieten“ for public content packages (saved at once); delete after asking. „Pakete erzeugen“ opens the drawer `…/pakete/erzeugen` (`OfficialPackagesGenerateView`): source (a workbench or the official library), kind, „Je Inhalt ein Paket“ (content with a package of its own marked and passed over) or „Ein Paket für die Auswahl“ (title and summary, English optional), the content ticked off by name; monsters, items and spells suggest groups (`generation.ts`: creature type, category, spell list, read from the modules' lists) that tick their content and name the package.
- „Regelwerke“ `/offiziell/regelwerke`: code, status, version, usage; drawer `…/neu`.

## Rulesets

- `/offiziell/regelwerke/:ruleset` (short id):
  - shows what the next version changes (`GET …/changes`, by kind with changed fields through `historyFieldKey`);
  - releases a version (label ≤20, note);
  - lists versions with who released them and downloads their file;
  - changes name, description, attribution and status (`useVersionedForm`, `rulesetEditing.ts`);
  - deletes an unused ruleset after asking.
- `/offiziell/neu` (`EditorDrawer`) creates one with the level table (proficiency bonus prefilled `2 + ⌊(level − 1)/4⌋`, experience optional) and the 20 × 9 spell slot grid (empty cells left out), both takeable from another ruleset.

## Workbench, official campaign, official library

- Navigation (`core/navigation`): in a workbench the campaign navigation shows overview, compendium, monsters and settings (`inWorkbench`); in an official campaign or the official library every content section and the settings, nothing of play or sharing (`inOfficialContainer`). None has a player view.
- The official library is a library the viewer doesn't own (`isOwnLibrary` in `@/core/campaign/campaign`: only the own library has the address `/bibliothek`, the official one is `/k/<ref>` with an overview); its list menus offer only publishing.
- Their overview is `WorkbenchOverview`: what it is for, its parts, the way to the ruleset's page, the official campaigns and publishing, or the official content.
- Settings: a workbench's and the library's only the Daten tab, an official campaign's all but player rights. The Daten tab of a workbench and the official library brings datasets (ZIP in the export format) through „Datensatz einspielen“ (`import-export`), the app's way to `content:import`.
- Each is current only where its address is open (never remembered as the last campaign, `isPlayedCampaign`).
- The top bar carries the chip „Offizielle Werkbank“/„Offizielle Kampagne“/„Offizielle Bibliothek“ (`WorkbenchNotice`, shell `header` part).
- Publishing from one says the package is listed at once without review.

## In ordinary campaigns

- The campaign create dialog offers the official packages marked for the chosen ruleset's edition as checkboxes (`officialPackages`).
- Settings › Daten offers a campaign without official install „Offizielle Inhalte übernehmen“ (`ContentUpdatesCard`), one with it „Fehlende nachladen“; the lists of rule content and monsters take over their kind alone (`useImportMenu`, `import-export`).
