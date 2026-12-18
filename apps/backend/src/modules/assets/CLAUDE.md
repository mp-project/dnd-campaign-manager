# assets (backend module)

The content kernel: content types, `ContentAccess`, write access, references, text rendering and the content kit (`kit/`) are described in `apps/backend/CLAUDE.md` (Content kernel, Module layout and request flow).

- `GET /me/recent-content` (dashboard): content the account changed in the last 90 days by its history (`HistoryPort.listRecentAssetsOf`), not archived and still readable, newest first, at most 8.
