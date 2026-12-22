# items (backend module)

`ITEM` (`kind: "RULE"`) and item instances (`item_instances`). Follows the rule module pattern in `apps/backend/CLAUDE.md` (Module patterns).

## Items

- Category details are typed columns of one `items` row:
  - check constraints allow a category's columns only for it;
  - the create DTO is a `discriminatedUnion` on `category`;
  - changing category means emptying the old fields in the same request.
- Effects carry `activation` (`CARRIED`, `EQUIPPED`, `ATTUNED`, `ON_USE`).
- Attunement is a yes/no: `attunementMode` `NONE`/`REQUIRED` (one constant `ATTUNEMENT_MODES`; an item requiring it does nothing until attuned). The frontend names it only where required, with the one text `ATTUNEMENT_LABEL` (`modules/items/model.ts`).
- `baseItem` (jsonb, `MAGIC_ITEM` only; the only magic items besides weapons, armor and shields with a `magicBonus`): what an instance can be made of ("Weapon +1", "any sword"): category `WEAPON`/`ARMOR`, narrowed by weapon categories, combat types, armor categories and named items (empty lists allow any; named ones are `DEFINITION` references). `domain/BaseItem.ts`: `fitsBaseChoice` (the SQL of the catalog's `baseFor=<asset>` says the same), `withBaseItem` puts the base's category, weapon and armor columns and weight into the item. Weapons and armor with values of their own stay `WEAPON`/`ARMOR`.
- `POST fork` makes a custom copy (`forkedFromAssetId`, not a reference; a `ContentMutation`, not a kit write use case) that keeps the source's pictures (`MediaService.copyAssignments`: same files of the campaign, role, order, texts, visibility; global sources have none).
- Items report `ITEM_CATEGORY_*`, `TOOL_CATEGORY_*` as properties references may forbid.
- An item with instances can't be archived: 409 `details.reason` `itemHeld` with `instances`, the holders the actor reads as `blockingUsages`.

## Instances

- `item_instances`, routes `/campaigns/:campaignId/item-instances`, tracked (`itemInstance`), with stack, owner, equip/attune rules (actors only, max three attuned, single pieces).
- `quickAccess`: where an actor has it at hand ("belt"), null in the pack; ends when it moves to another owner, like equipment and attunement.
- Commands check the version strictly; `transfer`/`split`/`merge` can't be undone (reverse with the opposite command).
- `baseItemAssetId`: the chosen base, mundane and allowed by the definition (409 `details.reason` `baseItem`), open (null) until chosen: no attack or armor class then. `resolve` calculates with it, a proficiency in the base counts; an item used as a base is held like one with instances.
- A stack holds at most `ITEM_MAX_QUANTITY` pieces (409 `quantityLimit`).
- State a changed definition no longer allows (more than one piece of an item no longer stackable, charges above a lower maximum or without charges) stays and may only shrink.
- Knowledge per player (`item_instance_knowledge`, tracked `itemInstanceKnowledge`): `SEEN`, `IDENTIFIED` shows the player view even unreleased.
- Changes of instance knowledge send `characters` and `items` over realtime; item changes go through `PublishItemChangesHandler` (resource `items`).
- GM/editors only until character modules use `ItemsModuleDependencies` (`service`, `instances`); characters hold their inventory through `ItemsModuleDependencies.instances` (`ItemInstancesService.identifiedHeldItemIds`, `ItemsService.resolve`), see `../characters/CLAUDE.md`.
