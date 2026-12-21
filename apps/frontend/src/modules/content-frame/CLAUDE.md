# content-frame (frontend module)

What surrounds one open content (dialog, peek, pinned window, editor head), in one request for all its parts. Routes and rights: `apps/backend/src/modules/content-frame/CLAUDE.md`.

- `useContentFrame(campaignId, assetId)`: name, own id, licence and languages, origin, cover. Parts of a window read it instead of asking on their own; same key, so one request. `useContentCover` is the cover alone, `useFramedContent` what a window needs to show a kind's `body` (`contentId`, `name`, `gone`).
- The cover's links go into the cache of `mediaLinkQuery` (`keepMediaLinks`), so its picture asks for none.
- `ContentAppearances`: "Kommt vor in" (factions, quests, encounters, scenes as the sections of their modules), one request once scrolled into view (`useSeen`).
- Both keys lie below `campaignKey(…, "frame")` and reload with any other invalidation of the campaign (`FollowingQueryClient`), except the game table's. No save has to name them.
