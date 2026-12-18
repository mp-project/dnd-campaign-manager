# spells (backend module)

`SPELL` and `SPELL_LIST` (`kind: "RULE"`). Follows the rule module pattern in `apps/backend/CLAUDE.md` (Module patterns); spells keep their own listing (not `ContentListing`).

- Storage: flat core columns (one per history field) + jsonb parts; check constraints repeat column rules; `validateSpellDefinition`.
- Lists hold `spellIds` (kind `ENTRY`), spells may name `spellListIds` (kind `LIST`), so a custom spell can join a global list for one campaign.
- A released custom list reveals its custom spells.
- List filters `level`/`school`/`list` take repeated values via `valueListQueryDto` (`list` at most 20, also on the campaign's own list); list entries carry `lists` (readable lists by entry or named by the spell).
- Routes the frontend uses: `GET …/lists` (a spell's lists), `GET …/catalog/spell-lists/:id/spells` (a list's readable spells), `POST …/catalog/spells/:id/resolve`, `POST …/catalog/spells/:id/fork`.
- Slots, prepared spells, concentration and `actor_spell_assignments` come with actor modules via `SpellsModuleDependencies.service` (`requireSelectableSpell`, `checkSpellAccess`, `listsOfSpell`) and `resolveSpellCast`.
- Realtime: `PublishSpellChangesHandler` sends `spells` to the members for spells and lists (no ids).
