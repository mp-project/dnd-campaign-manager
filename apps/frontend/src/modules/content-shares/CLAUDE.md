# content-shares (frontend module)

Shares of story content. The module has no page in the campaign area: a content's editor sets its share (story content pattern in `apps/frontend/CLAUDE.md`: `contentSharesQuery`, `ShareAudienceField`, `syncSavedContentShare`/`shareAudienceOf`). Its one page is the players' discoveries.

## Discoveries (player area only)

- `/k/<campaign>/spiel/entdeckungen` lists everything revealed to the player (`useDiscoveries` in `discoveries.ts`):
  - a player's shares by `revealedAt` (an administrator playing along: those for all players);
  - for game master and editors in the player view every share by `createdAt`.
- One `DataTable` (`selectable`) with tabs per kind and count (`?art=orte|personen|fraktionen|quests|encounter|monster`, `DISCOVERY_KINDS`), a search by name, sort newest/oldest and client paging.
- "Entdeckt" names the session by the chronicle's time rule (`sessionAt` in `sessions/model.ts`, mirrors `SessionsRepository.findAt`) and the date.
- From `xl` a click on a row shows `DiscoveryPreview` beside the table: cover, the kind's peek body via `useFramedContent`, "Ansehen", pin, a place's "Im Atlas zeigen". The name opens the peek everywhere.
- The story modules' own player pages (places, persons, factions, monsters, quests, encounters) left the navigation but keep their addresses (`meta.nav` `player-discoveries`).

## On the overview

- `RecentDiscoveries` (player overview, see `campaigns`) links here: a tile per kind with its count leading to that tab, then `revealedSharesQuery`, the player's shares newest reveal first with the kind in the singular, opened through `useContentOpener`. For game master and editors in the player view it lists the campaign's shares ("Zuletzt freigegeben").
