# npcs (frontend module)

Persons (`NPC`, "Personen"). Follows the list page, view, editor and story content patterns in `apps/frontend/CLAUDE.md` (Content module patterns). The stat block parts live in `modules/actors`.

## Pages and list

- GM/editors `/k/<campaign>/welt/personen` (after "Orte" in "Welt"), players `/k/<campaign>/spiel/personen` (the persons shared with them, player view).
- A list or cards (`ResultBar` switch, desktop only, remembered in `localStorage`); portrait from the cover (`NpcPortrait`, else initials in the role's colour).
- Filters: role, place (from the loaded persons), attitude, life status, visibility (the share, `contentSharesQuery`), "Archiviert".
- Sort by name, attitude, last change.
- Species and place as columns only from `2xl`, else below the name; species named by the glossary term of the edition.
- Menu: view, pin, archive with undo, restore.
- Realtime `npcs`, `content-shares`, `locations`, `species` reload its queries (`campaignKey(…, "npcs")`).

## View

- `NpcContent` (dialog `…/:npc`, peeks and pinned windows of `NPC`): portrait, role label, epithet, role/attitude/life status, species and place (opening their own views), appearance, voice (full view), description, secret, relationships, GM notes; in the full view the stat block.
- Relationships show in both directions as sentences from the shown person's side (`npcs.relationshipLines.<OUT|IN>.<kind>`, "Steht unter …"/"Steht über …"), the other person opening its view.
- The dialog lists the person's factions (`PersonFactions` of `modules/factions`, in `ContentAppearances`).

## Editor

- `…/neu`, `…/:npc/bearbeiten` from menu, dialog and "Person erstellen".
- Sections:
  - Grunddaten: role with own label, epithet, summary, status;
  - Sichtbarkeit: the share (`ShareAudienceField`);
  - Haltung & Verbleib: attitude, life status, species from the compendium via `ContentReferenceInput` or as text, the place from the active places in tree order;
  - Darstellung;
  - Beziehungen;
  - Geheimnis & Notizen (reveal only once stored);
  - Porträt (`CoverPicker`);
  - "Statblock" (`NpcStatBlockSection`, see `modules/actors`) and "Fraktionen" (`MembershipsField` with `side="person"`, see `modules/factions`);
  - Verknüpfungen, Verlauf.
- `npcEditing.ts`: the species source switch empties the other; `LOCATION_*` and a species the campaign may not use show at their field.
- Relationships (`NpcRelationshipsField`) are saved at once as links:
  - the person's own ones (`GET …/links?direction=outgoing&relationType=NPC_RELATIONSHIP` for their versions) with the kind to change and remove;
  - a row to add one;
  - those of others listed (changed there).
- `CreateNpcDialog`: the short editor other modules offer as "Neue Person anlegen" (the faction editor's members).

## From the PDF sheet

- "Übernehmen" › "Aus PDF-Steckbrief …" reads our filled NPC template in the browser (`readTemplate` of `modules/guides`: form fields only, no scans or foreign forms) and opens the editor of a new person with its values; nothing is saved before the user does.
- `npcTemplate.ts` maps the fields: place and species by name when exactly one fits (else the species as text, the place named in the editor's note), the attitude by its name in either language, the typical line below the voice, what has no field into the game master's notes under headings. The portrait isn't taken over.
