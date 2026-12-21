# actors (backend module)

Stat blocks of creatures (`src/modules/actors`): no routes, no content type. Table `actors`, one per asset, tracked `actor`, history hanging off the owning content's asset.

## Columns

- `size` (`TINY` … `GARGANTUAN`), `creatureType`, `creatureSubtype`, `alignment`.
- One jsonb part per area; the parts form one history group; distances in feet:
  - `abilities` with saving throw proficiency/override;
  - `skills` `NONE`/`HALF`/`PROFICIENT`/`EXPERTISE` with override;
  - `speeds`, `senses`;
  - `languages` (codes, telepathy);
  - `defenses` (damage types or conditions);
  - `combat` (armor class, hit point formula/maximum, initiative, proficiency bonus, legendary actions; null = computed);
  - `traits` (traits and actions with attack, recharge, uses, legendary cost).

## Derived values

- Only base values are stored. `deriveStatBlock` computes modifiers, saving throws, skill bonuses, passive perception, armor class, hit points and initiative on reading (proficiency bonus of the owner's challenge rating or level unless given).

## Used by owning modules

- Owning modules call `ActorsModuleDependencies.service` in their action: `createBase`, `updateStatBlock` with the actor's `expectedVersion`, `findByAssetIds`, `statBlockOf`, `toResponse` with rendered trait texts.
- The vocabulary (abilities, skills, sizes, creature types, alignments, damage types, conditions, senses, movement modes, currencies, challenge ratings with experience and proficiency bonus, the same in 2014 and 2024) is `#core/rules/vocabulary`, codes as in the frontend's.
