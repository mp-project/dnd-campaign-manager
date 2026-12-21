# factions (frontend module)

Factions (`FACTION`, "Fraktionen"). Follows the list page, view, editor and story content patterns in `apps/frontend/CLAUDE.md` (Content module patterns).

## Pages and list

- GM/editors `/k/<campaign>/welt/fraktionen` (after "Personen" in "Welt"), players `/k/<campaign>/spiel/fraktionen` (the factions shared with them, player view).
- A table with:
  - the emblem (cover, else the faction sign, `FactionEmblem`), name, epithet, summary and relationship badges (at most three, close ones first);
  - kind with state;
  - seat (own column only from `2xl`, else below the name);
  - leadership with the known member count;
  - visibility (the share).
- Filters: kind, seat (from the loaded factions), state, visibility, "Archiviert".
- Sort by name, known members, last change.
- Menu: view, pin, archive with undo, restore.
- Realtime `factions` and `content-shares` reload its queries (`campaignKey(…, "factions")`).
- Reputation column, tier filter and sort by points come from `modules/reputation` (see there).

## View

- `FactionContent` (dialog `…/:faction`, peeks and pinned windows of `FACTION`): kind, epithet, state/status, seat and leaders (opening their own views), the estimate (full view), summary, motto, emblem text, goals, description, secret, known members (leaders marked), relationships, GM notes.
- Relationships are one sentence per kind (`factions.relationshipLines.<kind>`, the same from both sides).
- Names inside translated sentences go through `aroundName`/`NAME_MARK` (`@/core/i18n/nameInSentence`).

## Editor

- `…/neu`, `…/:faction/bearbeiten` from menu, dialog and "Fraktion erstellen".
- Sections:
  - Grunddaten: kind, epithet, summary, status;
  - Sichtbarkeit (the share);
  - Lage & Sitz: state, the estimate typed as text, the seat from the active places in tree order;
  - Darstellung: motto, emblem text, goals, description;
  - Mitglieder;
  - Beziehungen;
  - Geheimnis & Notizen;
  - Wappenbild (`CoverPicker`);
  - Verknüpfungen, Verlauf.
- `factionEditing.ts`: `LOCATION_*` shows at the seat.

## Members and relationships

- Both are saved at once as links.
- `MembershipsField` (`side` `faction` or `person`): the role to change, remove at the person, where the link is stored.
  - A faction's editor offers "Neue Person anlegen" below the person search (the short `CreateNpcDialog` of `modules/npcs`) and adds the new person at once.
- `FactionRelationshipsField`: every relationship, whichever side stores it, changed and removed at its source.
- A person's dialog lists its factions (`PersonFactions` in `ContentAppearances` of `modules/content-frame`), and its editor has the section "Fraktionen" (`MembershipsField` with `side="person"`).
