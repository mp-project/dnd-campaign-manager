# search (backend module)

Campaign and global search and the asset lookup; no table.

- `GET /campaigns/:campaignId/search?q=&types=&limit=&facet=` searches by name, tag, summary (`matched`), ignoring case, accents and small typos (pg_trgm + unaccent, migration 0046).
  - **Queries must use `lower(immutable_unaccent(…))`** to hit the GIN indexes; the tag match is written as `id = any(array(…))`.
  - `q` from 2 chars (1 within `types`; empty with `types` lists by name).
  - The only visibility rule is `ContentAccess.searchWhere`.
- `POST /campaigns/:campaignId/assets/lookup` (≤100 ids) resolves mentions for readable assets; unreadable ids come back in `unavailable` with `reason` (`ARCHIVED`, `NOT_RELEASED`, `UNAVAILABLE`; rule in `ContentAccess.unavailableReason`, DTO `#core/content/unavailable`).
- `GET /search?q=` finds own non-archived campaigns and people of shared campaigns (never oneself or strangers); `GET /campaigns?search=` matches members the same way.
