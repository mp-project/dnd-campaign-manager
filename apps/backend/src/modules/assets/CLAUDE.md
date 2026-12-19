# assets (backend module)

The content kernel: content types, `ContentAccess`, write access, references, text rendering and the content kit (`kit/`) are described in `apps/backend/CLAUDE.md` (Content kernel, Module layout and request flow).

- `GET /me/recent-content` (dashboard): content the account changed in the last 90 days by its history (`HistoryPort.listRecentAssetsOf`), not archived and still readable, newest first, at most 8.
- **Licence** (`assets.license`, codes and rules in `#core/content/license`): the SRD codes carry no attribution (the app shows the prescribed text word for word), CC BY / CC BY-SA / `OTHER` need one, `QUESTARIA` allows use within the app only.
  - `GET`/`PUT /campaigns/:campaignId/assets/:assetId/license`: everybody who reads the content reads it (`editable` says whether they may state it), whoever may edit the content states it (`assets.updateLicense`, asset version, undoable).
  - It travels with the content: forks and duplicates call `AssetsService.copyLicense` (**every new copying use case must**), exports and imports carry `asset.license`, packages collect it.
