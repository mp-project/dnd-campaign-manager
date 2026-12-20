# seasonal-themes (backend module)

The seasonal decoration of the whole site (public pages and app), e.g. `WINTER` ("Julfest"). Table `seasonal_theme_settings`: at most one row (`id` 1), untracked; no row = nothing shown.

- Set only by the admin website through the kernel (`SeasonalThemesModuleDependencies.service.setTheme(input, adminId)`, `findSetting`): theme plus mode `OFF` | `ON` | `WINDOW` (`startsAt` before `endsAt`, both only for a window; refused with `ValidationError`). Logs `seasonalTheme.changed`.
- `GET /seasonal-theme` (public, default `revalidate`: asked every time, unchanged answers 304) answers only `{ theme }` shown right now, never modes or dates. The row is cached a minute in `cacheStore`, dropped on change. No realtime: pages ask after their first paint and on every window focus, so a switch shows on reload or the next focus.
- Whether a person sees it is their account setting `seasonalDecor` (`user_settings`, `users` module); the decoration itself lives in the frontend.
