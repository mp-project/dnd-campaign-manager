# Kampagnenmodell (JSON)

Alle Inhalte einer Kampagne in einer Datei, die man von Hand (oder mit Claude) befüllt und aus der später Beispielinhalte angelegt werden.

- `campaign.schema.json`: JSON-Schema (Draft 2020-12). Feldnamen, Aufzählungen und Grenzen kommen aus den Create-DTOs des Backends.
- `campaign.template.json`: kleines, zusammenhängendes Beispiel („Die Schatten von Elaria“) mit jeder Inhaltsart. Als Ausgangspunkt kopieren. Durch `"$schema"` bieten Editoren wie VS Code Vervollständigung und Prüfung an.

## Aufbau

| Abschnitt | Inhalt | Modul / Asset-Typ |
|---|---|---|
| `campaign` | Name, Regelwerk (`DND_5E_2014`/`DND_5E_2024`), Status, Spieltag, Cover | campaigns |
| `settings` | Tischregeln, Spielerrechte, Einheiten, Ruf (an/aus, Weitergabe), Gruppe für Encounter | campaign-settings |
| `members` | Spielleitung (`OWNER`), Editoren, Spieler | campaign-memberships |
| `tags` | Schlagworte | tags |
| `compendium.items` | Gegenstände | items (`ITEM`) |
| `compendium.spells`, `spellLists`, `feats`, `backgrounds`, `species` (mit `variants`), `classes`, `subclasses`, `features` | eigene Regelinhalte | spells, feats, backgrounds, species, classes, subclasses, features |
| `world.locations` | Orte mit Hierarchie, Wegen, Karte, Markierungen | locations (`LOCATION`) |
| `world.npcs` | Personen mit Beziehungen und Statblock | npcs (`NPC`) |
| `world.factions` | Fraktionen mit Mitgliedern und Beziehungen | factions (`FACTION`) |
| `world.monsters` | Monster mit Statblock und Beute | monsters (`MONSTER`) |
| `adventure.quests` | Quests mit Zielen, Voraussetzungen, Gegenständen, Belohnung | quests (`QUEST`) |
| `adventure.encounters` | Encounter mit Gegnern, Personen, Ablauf, Proben, Belohnung, Battlemap | encounters (`ENCOUNTER`) |
| `adventure.storylines` | Storylines mit Akten, Routen, Szenen (`sections`) und Wegen mit Bedingungen | storylines (`STORYLINE`, `STORYLINE_SECTION`) |
| `notes` | Notizen, Handouts, Lore, Hinweise, Tagebuch | notes (`NOTE`) |
| `reputation.accounts` | Ruf-Konten mit Startwert und Änderungen | reputation |
| `campaignState.flags` | Story-Merker (gesetzt ja/nein) | campaign-state |
| `music.playlists`, `music.sounds` | Playlists mit Stimmung und Titeln, Sounds (Ambience/Effekt) mit Datei | audio (`PLAYLIST`, `SOUND`) |

Charaktere und Sitzungen fehlen noch, weil es die Module noch nicht gibt; sie kommen als eigene Abschnitte dazu.

## Kürzel

Jeder Inhalt hat ein `id` aus Präfix und Slug: `ORT-silberhafen`, `PER-mara-krell`. Der Slug ist frei wählbar (Kleinbuchstaben, Ziffern, Bindestriche) und muss in der Datei eindeutig sein.

| Präfix | Art | Präfix | Art |
|---|---|---|---|
| `SPI` | Mitglied (Spielleitung/Spieler) | `GEG` | Gegenstand |
| `TAG` | Schlagwort | `ZAU` | Zauber |
| `ORT` | Ort | `ZLI` | Zauberliste |
| `PER` | Person | `TAL` | Talent |
| `FRA` | Fraktion | `HIN` | Hintergrund |
| `MON` | Monster | `SPZ` | Spezies |
| `QUE` | Quest | `VAR` | Spezies-Variante |
| `NOT` | Notiz | `KLA` / `UKL` | Klasse / Unterklasse |
| `ENC` | Encounter | `MRK` | Merkmal |
| `STL` | Storyline | `MKR` | Story-Merker |
| `SZE` | Szene einer Storyline | `PLY` / `SND` | Playlist / Sound |

Inhalte aus dem Regelwerk (global, nicht in der Datei angelegt) heißen `global:<typ>:<code>`, z. B. `global:item:longsword`, `global:species:human`. Typen: `item`, `spell`, `spell_list`, `feat`, `background`, `species`, `class`, `subclass`, `feature`. Der Code muss in der Zieldatenbank existieren (es gibt keine Inhalts-Seeds).

## Verweise

Verweisfelder tragen Kürzel statt UUIDs und heißen ohne `Id`/`AssetId`. Beim Anlegen werden sie in der Reihenfolge der Abhängigkeiten (Kompendium → Musik → Orte → Personen → Fraktionen → Monster → Merker → Quests → Ruf → Encounter → Storylines mit Szenen, dann ihre Wege → Notizen) in IDs übersetzt.

| Modell | API |
|---|---|
| `location.parent` | `parentId` (Orts-ID) |
| `location.connections[].target` | `connections[].targetId` (Orts-ID), `key` wird erzeugt |
| `location.markers[].target` | `targetAssetId` |
| `npc.species` / `npc.location` | `speciesAssetId` / `locationAssetId` |
| `npc.relationships[]` | Link `NPC_RELATIONSHIP` (Quelle = diese Person, `metadata.kind`) |
| `faction.seat` | `seatLocationAssetId` |
| `faction.members[]` | Link `MEMBER_OF` (Person → Fraktion, `metadata.role`) |
| `faction.relationships[]` | Link `FACTION_RELATIONSHIP` (symmetrisch: nur bei einer Fraktion eintragen) |
| `monster.loot.items[].item` | `itemAssetId` |
| `quest.giver` / `handIn` / `location` | `giverAssetId` / `handInAssetId` / `locationAssetId` |
| `quest.items[].item`, `rewards.items[].item` | `itemAssetId` |
| `quest.prerequisites[]` `quest` / `item` / `subject` | `questAssetId` / `itemAssetId` / `subjectAssetId` |
| `quest.rewards.reputation[].subject` | `subjectAssetId` |
| `reputation.accounts[].subject` | `subjectAssetId` |
| `encounter.location` / `monsters[].monster` / `npcs[].npc` | `locationAssetId` / `monsterAssetId` / `npcAssetId` |
| `encounter.rewards.items[].item`, `rewards.reputation[].subject` | `itemAssetId` / `subjectAssetId` |
| `encounter.battlemapImage` | Bild mit Rolle `BATTLEMAP` |
| `storyline.sections[]` | eigene Szenen (`POST …/storylines/:id/sections`), `act` → `actKey` |
| `section.location`, `steps[].location` / `npc` / `encounter` | `locationAssetId` / `npcAssetId` / `encounterAssetId` |
| `section.effects[]` `flag` / `quest` / `subject` / `item` | `flagId` / `questAssetId` / `subjectAssetId` / `itemAssetId` |
| `storyline.connections[].from` / `to` | `fromSectionId` / `toSectionId` (Szenen-IDs) |
| `section.nextStoryline` | `nextStorylineAssetId` (Asset-ID der Storyline; Ende erst anlegen, wenn beide Storylines da sind) |
| Bedingung `section` / `flag` / `quest` / `subject` | `sectionId` / `flagId` / `questAssetId` / `subjectAssetId` |
| `playlist.tracks[]`, `sound.file` | hochgeladene Audiodatei, zugeordnet mit Rolle `TRACK` (`title`, `artist` als Bildunterschrift `caption`) |
| `location.ambience[]`, `section.ambience[]` | `ambienceAssetIds` (Sounds der Art `AMBIENCE`) |
| `section.playlist`, `storyline.playlist`, `encounter.playlist` / `encounter.sounds[]` | `playlistAssetId` / `soundAssetIds` |
| `note.author` / `visibleTo` | Verfasser / Nutzer-IDs der Spieler |
| `related[]` (jeder Inhalt) | Link `RELATED_TO` |
| `tags[]` | `tagIds` des Assets |
| Erwähnung im Markdown `@[Name](PER-mara-krell)` | `@[Name](npc:<assetId>)` |

## Gemeinsame Felder

- Jeder Inhalt: `id`, `name`, `summary`, `status` (`DRAFT`/`ACTIVE`), `tags`, `related`, `cover`.
- Story-Inhalte (Orte, Personen, Fraktionen, Monster, Quests, Encounter): `sharedWith` (`null` = nur Spielleitung, `"ALL"`, oder Liste von `SPI-…`; Entwürfe werden nie geteilt), `epithet`, `description` (Markdown), `gmNotes`; Orte, Personen und Fraktionen zusätzlich `secret` + `secretRevealed`.
- Playlists und Sounds werden nie geteilt (nur Spielleitung und Editoren); Spieler hören sie nur am Gerät der Spielleitung.
- Storylines und Szenen werden nie geteilt (nur Spielleitung und Editoren); sie haben `description` und `gmNotes`, aber kein `sharedWith`.
- Regelinhalte: `code`, `releasedToPlayers`. Gegenstände sind voll beschrieben; bei Zaubern, Talenten, Hintergründen, Spezies, Klassen, Unterklassen und Merkmalen stehen die Regelteile in `definition`, genau wie im Body der jeweiligen Create-Route (Verweise darin ebenfalls als Kürzel).
- Bilder (`cover`, `map`): `file` (vorhandene Datei) oder `prompt` (Beschreibung zum Erzeugen), `altText` (Pflicht, wenn Spieler es sehen), `visibleToPlayers`.
- Entfernungen in Fuß, wie die API sie speichert (die Einstellung `units` wirkt nur auf die Anzeige).

## Was das Schema nicht prüft

Ob Kürzel eindeutig sind und ob jeder Verweis auf einen vorhandenen Eintrag des passenden Typs zeigt, ob ein Ort unter einem Ort höherer Ebene liegt und ob es genau eine Spielleitung gibt, kann JSON-Schema nicht ausdrücken. Ebenso Regeln über mehrere Felder, die erst die API prüft (Felder je Gegenstandskategorie, Edition bei Talenten, Ruf-Konten nur für Orte der Arten WORLD/REGION/CITY/VILLAGE/DISTRICT). Bei Storylines: höchstens eine aktive START-Szene, Wege nur zwischen Szenen derselben Storyline und nie von einem Ende aus, Ausgänge in `outcomeKeys`/`outcomeKey` müssen an der Szene existieren, `act`/`routeKey` an der Storyline, LINEAR erlaubt je Szene höchstens einen Ausgang und einen Weg (Nebenschauplätze ausgenommen); Bedingungen höchstens 4 tief. Nebenschauplätze (`SIDE`) liegen an keinem Weg, nur sie haben `entryCondition`/`repeatable`, nur Enden `nextStoryline` (nie die eigene Storyline); Szenen, die eine Bedingung (auch einer Variante) nennt, gehören zur selben Storyline.
