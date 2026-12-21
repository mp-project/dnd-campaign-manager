# actors (frontend module)

Stat block view and editor parts shared by monsters and persons. No routes, not registered as a module; its locales load by folder.

- View: `StatBlockView`, `StatBlockTraits`, `format.ts`.
- Editor sections: `StatBlockBasicsFields`, `StatBlockDetailsFields`, `StatBlockTraitsField`.
- `statBlockEditing.ts`: one flat form per part; derived values are computed live like the backend's `deriveStatBlock`.
- Persons: the person editor's section "Statblock" (`NpcStatBlockSection`: switch, level, "Werte aus Monster übernehmen" copying once); the person dialog shows the stat block in the full view.
