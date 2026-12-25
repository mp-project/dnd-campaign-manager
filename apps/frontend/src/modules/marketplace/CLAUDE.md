# marketplace (frontend module)

Packages others adopt (look of the clickdummy's marketplace), publishing, and the account's library (8.4: own content, private bundles, copies both ways). Account pages, no content list pattern. Reasons `packageKind`, `alreadyReported`, `ownPackage`, `importRunning` in `errors.ts`.

## Marketplace

- Account page `/marktplatz` (nav "Meine Inhalte", nginx app area).
- While nothing is searched or filtered the official packages stand on a navy shelf (`OfficialShelf`): the most adopted large with a tile per kind of content it holds, each opening its page at that kind (`?bereich=<file>`), the others as cards, both as `PagedSlider` (five rows of tiles, one of cards), so the shelf keeps its height. Below, „Kampagnen & Community“ holds the rest.
- Approved packages as cards (`PackageCard`): cover or, without one, the crest of its kind (`PackageCover`: gold ring on navy, so no empty area), title, kind with number of contents, official/author/„Von dir“, version, edition, „Genutzt in …“ (the viewer's campaigns holding it) else adoptions, „Ansehen“.
- Search; `ListToolbar` filters kind, language, edition (`editionYear` several; packages without edition match every year); sort popular/updated/name; "Weitere laden" (infinite query below `globalKey("marketplace")`, reloaded by realtime `marketplace`).
- Languages (`language.ts`): cards, shelf and page show title, texts, content names, previews and picture captions in the viewer's language where translated (`packageIn`, `packageDetailIn`), else the original; the page's language badge names every language.
- Covers through `PackageCover` (the kind's sign without one; a broken link reloads the marketplace's queries once).
- Official packages carry the badge „Offiziell“ (cards, dialog, own packages); the filter „Herkunft › Nur offizielle“ sends `official=true`; versions name who published them; origins of official packages read „offizielles Paket“.

## Package page

- `/marktplatz/:package` (`PackageView`, short id) opens `PackageDialog`:
  - on top a tile per kind of content with three fanned pictures (`PackageCategories`, kinds without pictures show their sign); a tile opens over the others as a slider of its pictures (`PackageGallery`: arrows, diamonds or a counter, captions; a tile without pictures scrolls to the contents below, also when opened from the shelf; one kind: the slider directly, without pictures the crest);
  - badges (adopted before, own), „Bereits genutzt in …“, author, version with date, size;
  - for a campaign package „Auf einen Blick“ (`PackageOverview`);
  - the contents of one kind at a time (the tile opened last or the select beside the heading, else the first; eight per page of a `PagedSlider`) with a thumbnail and a short line of its main values per piece (`usePackageFacts` in `facts.ts` words the preview's `facts` with the content modules' own formatters; `usePartLabel` in `parts.ts`, `contentFileIcon` in `model.ts`; versions without previews list names);
  - a piece opens its preview (`PackageEntryDialog`: picture, values, description, a note when it holds a secret);
  - description, versions with changelog.
  - the licences of what it holds (`LicenseNote`), last.
- „Übernehmen“ asks where to:
  - a content package into a campaign the viewer leads or edits that takes changes (`RadioCard`s, preselected when only one), then the campaign's import drawer (`campaign-settings-data-import?import=`, content type `package` in `IMPORT_KINDS`, checked like a mixed file);
  - a campaign package (`marketplace.adoptCampaign`) as a new campaign through `ImportCampaignDialog` with `resumeId`.
- „Melden“ (not own, once) with reason and optional text.

## Publishing

- „Paket veröffentlichen“ (the marketplace's primary action, closing returns there, and the library's published section) opens the drawer `/bibliothek/veroeffentlichen` (`PublishPackageView`, `marketplace-publish`). Steps:
  - Inhalte: first the kind (chosen content or the whole campaign), then the campaign it comes from (owned by the viewer); content ticked off in `PublishContentPicker` (the campaign's packageable content by name through the campaign search, a kind or every kind, a term, fifty at a time, drafts marked); what comes along and official content named from `POST …/marketplace/selection`.
  - Details: texts (a new package starts with the campaign's name and its description as plain text, `textsOfCampaign`, replaced on another campaign until the author changes them), language, tags, version label, changelog for a new version, cover from the campaign's pictures or uploaded there (`PackageCoverField`), the order of the content's pictures on the package's page (`PackagePicturesField` → `pictureAssetIds`, content packages only).
    Per further language a checkbox „Auch auf Englisch beschreiben“ opens title, summary and text in it (`PublishTranslationFields`, errors at `translations.<lang>.<field>`; not for library entries).
    The author chooses the licence for their own part (`LicenseFields` with `OWN_LICENSE_CODES`), not for library entries.
  - Prüfen.
- While a new package is put together, own packages of the same shelf holding the campaign or chosen content already (`publishedBefore`, by the newest version's source and `assetIds`) are named with „Neue Version“ (`PublishedBeforeNote`): the drawer goes on as a version of it, the chosen content added (`formAsNewVersion`). A suggestion only, a package of its own stays possible.
- `publishing.ts`: the form, checks mirroring the DTO, the request. Query `paket` (a new version from the newest one, next free label, campaign and kind fixed), `kampagne`, `art`, `inhalt`, `zurueck`. Reasons at their field: `labelTaken`, `coverUnavailable`, `contentUnavailable`.
- From a campaign: „Im Marktplatz veröffentlichen“ in the list menus of the packageable kinds after pinning (`usePublishAction`, owner only, also read-only) and a card in settings › Daten for the whole campaign.
- In a workbench (administrators) list menus offer only publishing (no library); the publish drawer offers the workbench it was opened from, and own packages from a workbench say every administrator keeps them.
- Own packages live in the library page; `/marktplatz/meine` and its `veroeffentlichen` redirect there. Author letters (`PackageLetter`: version, current state, the reviewers' reason, the package while listed) and mails lead to `/bibliothek`.

## Library page

- `LibraryView`, `/bibliothek` (nav "Bibliothek", nginx app area; the library is set up on the first visit). It shows „Eigene Inhalte“ (`LibraryContents`: the kinds of `LIBRARY_KINDS`), then two sections:
- „Bibliothek“: the account's storage as `UsageMeter` (the library's share below) and the `PRIVATE` packages (bundles, not withdrawn) as `OwnPackageCard` with `library` (no review states, versions "Gespeichert"). Menu: view and take over (`library-entry`, `PackageView` with `back`), new version, publish in the marketplace (`marketplace-publish?aus=<id>`, `formFromLibrary`: a new public package starting at 1.0).
- „Im Marktplatz veröffentlicht“, only while `PUBLIC` packages exist (pending ones included): the plan's package limit, each package with its state (in the marketplace, withdrawn, locked with reason) and versions (`StatusBadge` `BUILDING`/`IN_REVIEW`/`APPROVED`/`REJECTED`/`FAILED` with the reviewers' or build's reason, `storageFull` too). Menu: view, new version (not while one is built or reviewed).
- Every card has a visible „Entfernen“ that deletes it for good after asking.
- Saving is the publish drawer at `/bibliothek/speichern` (`library-save`: no description, language, tags or cover; `bodyOf(…, library)` sends `visibility: "PRIVATE"` for a new entry), reached through „In Bibliothek speichern“ beside „Im Marktplatz veröffentlichen“ (list menus, settings › Daten). The publish drawer also offers the library as source („Meine Bibliothek“).
- Origins of library entries read "Bibliothek" (`sourceIcon`, `source.library` in `OriginBadge`, `ContentOriginNote`, `ContentUpdatesCard`).

## Library routing and shell

- A kind's list lives at `/bibliothek/<art>` (`@/core/campaign/library`): inside the router the library is the campaign segment `bibliothek` (`/k/bibliothek/<campaign-area path>`; `campaignIdOfParam` and the guard resolve it through `libraryQuery`), the browser shows `/bibliothek/<slug>` (`libraryHistory` wraps the router's history, `toBrowserLocation`/`toAppLocation`; also `/bibliothek/daten` for its imports).
- There the shell is the library's (like the workbench):
  - `shownIn` in `core/navigation` shows only `LIBRARY_ENTRIES`; no player view;
  - the top bar shows „Deine eigenen Inhalte“, the sidebar heading „Bibliothek“;
  - `campaignHomePath` leads to `/bibliothek`; the guard sends the overview and player view there;
  - never remembered as the last campaign;
  - settings show only the Daten tab.

## Library content and rulesets

- Library content names its rulesets: rule editors (items, spells, spell lists, feats, backgrounds, classes, species, features) show `LibraryRulesetsField` (`modules/campaigns`) instead of the release switch and keep `rulesetIds` in their form.
- `@/core/campaign/libraryRulesets`: `rulesetIdsOf`, `rulesetValuesOf`; `useLibraryRulesets().createBodyIn` sends them only in the library, `defaults` starts a new one with the library's ruleset.
- Subclasses and variants take their parent's.
- Story content stays neutral: its editors drop the visibility section, and rule lists drop release.

## Copying both ways

- Goes through `LibraryCopyHost` (marketplace shell `surface`, opened by `openLibraryCopy` of `@/core/campaign/libraryCopyRequest`):
  - from the library's list menu „In Kampagne kopieren“ (a campaign the account leads or edits);
  - from a campaign's „Übernehmen › Aus meiner Bibliothek …“ (library content of the list's kind through the library's search).
- `useLibraryCopy` (`POST …/marketplace/library-copies`, asking again while `PREPARING`) then opens the campaign's import drawer. A library bundle's dialog copies the same way (`packageId`).
- A list's „Übernehmen“ menu adds „Aus meiner Bibliothek …“ (`marketplace.adopt`): the library with `?ziel=<campaign>`, whose dialog preselects that campaign.
- „In Bibliothek speichern“ in a campaign's list menu calls `useLibrarySave` (`POST …/marketplace/library-saves`) and opens the library's import drawer.
- `ContentUpdatesCard` offers „Aus Bibliothek aktualisieren“ for installs with `libraryChanged`.
