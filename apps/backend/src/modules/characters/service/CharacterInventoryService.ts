import type { SQL } from "drizzle-orm";
import type { AppDatabase } from "#core/db/pool";
import { ConflictError, ForbiddenError, NotFoundError } from "#core/error/http/index";
import { CHRONICLED_EVENTS, chronicledEvent } from "#core/chronicle/events";
import type { ActionScope } from "#core/history/types";
import type { ContentAccess } from "#src/modules/assets/index";
import type { CampaignSettingsModuleDependencies } from "#src/modules/campaign-settings/index";
import type { AddInventoryItemDto, ChangeInventoryItemDto } from "#src/modules/characters/domain/dto/InventoryDto";
import type { CharacterInventoryEntryDto } from "#src/modules/characters/domain/dto/ResponseCharacterDto";
import type { CharacterWithAsset, CharactersRepository } from "#src/modules/characters/domain/repository/CharactersRepository";
import type { CharacterStateRepository } from "#src/modules/characters/domain/repository/CharacterStateRepository";
import type { HeldItem, ResolvedCharacter } from "#src/modules/characters/service/CharacterSheetService";
import type { CarriedOverDto, StartingEquipmentDto } from "#src/modules/characters/domain/dto/CreateCharacterDto";
import { classStartingEquipment, fitsClassFilter, type ClassEquipmentOption } from "#src/modules/characters/domain/StartingEquipment";
import { changeCoins } from "#src/modules/characters/domain/CharacterState";
import { parseClassDefinition, type ClassesModuleDependencies } from "#src/modules/classes/index";
import { ATTUNEMENT_LIMIT, effectiveKnowledge, type ItemsModuleDependencies, withBaseItem } from "#src/modules/items/index";

const refusedAll = (issues: { path: (string | number)[]; code: string; message: string }[]) =>
  new ConflictError("The starting equipment doesn't fit", {
    issues: issues.map((issue) => ({ ...issue, path: ["startingEquipment", ...issue.path] })),
  });
/** Rows a new character's belongings may become; pieces that don't stack are one row each. */
const SINGLE_PIECES_MAX = 200;
const tooManyPieces = () => new ConflictError("Too many single items at once", { reason: "tooManyPieces" });
const refused = (path: (string | number)[], code: string, message: string) => refusedAll([{ path, code, message }]);

const archivedConflict = () => new ConflictError("Archived characters hold their items unchanged", { reason: "characterArchived" });

/**
 * The items a character holds, as its reader may know them. Those who see the campaign whole know
 * every item; the character's player knows an item the campaign's compendium shows them or one
 * they identified, and otherwise only what anybody can see of it, by the name they know it by.
 * What an unknown item does still counts on the sheet (its armor class, its attack), but the sheet
 * names it like the inventory and leaves its spells and features out.
 */
export class CharacterInventoryService {
  constructor(
    private readonly items: ItemsModuleDependencies,
    private readonly settings: CampaignSettingsModuleDependencies["service"],
    private readonly characters: CharactersRepository,
    private readonly states: CharacterStateRepository,
    private readonly classes: ClassesModuleDependencies["service"],
  ) {}

  /** For the visibility rule of the owners' player: the items they hold that the viewer knows as identified. */
  identifiedHeldItemIds(input: { campaignId: string; owners: SQL; viewerId: string }): SQL {
    return this.items.instances.identifiedHeldItemIds(input);
  }

  /**
   * The new character's starting equipment: what it takes of its starting class's options (checked
   * here: an option of the class, alternatives, picks fitting the entry and usable in the campaign)
   * and of its background's (checked by the background while the sheet resolved). Items become
   * instances in its inventory (pieces of an item that doesn't stack each one of their own), coins
   * go into its purse. Wrong answers are 409 with paths under `startingEquipment`.
   */
  async giveStartingEquipment(
    scope: ActionScope,
    input: {
      found: CharacterWithAsset;
      access: ContentAccess;
      actorId: string;
      choice: StartingEquipmentDto;
      backgroundEquipment: ResolvedCharacter["backgroundEquipment"];
    },
  ): Promise<void> {
    const tx = scope.tx;
    const { character } = input.found;
    const items: { itemAssetId: string; quantity: number }[] = [];
    const coins: Record<string, number> = {};
    const addCoins = (from: Record<string, number>) => {
      for (const [code, amount] of Object.entries(from)) coins[code] = (coins[code] ?? 0) + amount;
    };

    if (input.choice.class) {
      const startingClass = character.classes[0];
      const found = startingClass && (await this.classes.findByAssetIds(tx, [startingClass.classAssetId])).get(startingClass.classAssetId);
      if (!found) throw refused(["class"], "EQUIPMENT_NO_CLASS", "The character has no starting class");

      const options = parseClassDefinition(found.characterClass).startingEquipment as unknown as ClassEquipmentOption[];
      const result = classStartingEquipment(options, input.choice.class);
      if (result.issues.length) throw refusedAll(result.issues.map((issue) => ({ ...issue, path: ["class", ...issue.path] })));

      const picked = await this.items.service.findByAssetIds(
        tx,
        result.items.filter((item) => item.filter).map((item) => item.itemAssetId),
      );
      const readable = await input.access.readableIds("CATALOG", [...picked.values()].map((row) => row.asset));

      for (const item of result.items) {
        if (item.filter) {
          const row = picked.get(item.itemAssetId);
          if (!row || !readable.has(item.itemAssetId) || row.asset.status !== "ACTIVE") {
            throw refused(["class", ...item.path], "REFERENCE_UNAVAILABLE", "The item can't be chosen in this campaign");
          }
          if (!fitsClassFilter(item.filter, row.item)) {
            throw refused(["class", ...item.path], "EQUIPMENT_FILTER", "The item doesn't fit this choice");
          }
        }
        items.push({ itemAssetId: item.itemAssetId, quantity: item.quantity });
      }
      addCoins(result.coins);
    }

    if (input.choice.background) {
      if (!input.backgroundEquipment) throw refused(["background"], "EQUIPMENT_NO_BACKGROUND", "The character has no background");
      items.push(...input.backgroundEquipment.items);
      addCoins(input.backgroundEquipment.coins);
    }

    const stackable = await this.items.service.findByAssetIds(tx, [...new Set(items.map((item) => item.itemAssetId))]);

    for (const item of items) {
      const stacks = stackable.get(item.itemAssetId)?.item.isStackable ? [item.quantity] : Array.from({ length: item.quantity }, () => 1);
      for (const quantity of stacks) {
        await this.items.instances.create(
          scope,
          { campaignId: character.campaignId },
          {
            itemDefinitionAssetId: item.itemAssetId,
            baseItemAssetId: null,
            quantity,
            customName: null,
            ownerType: "ACTOR",
            ownerAssetId: input.found.asset.id,
            state: { condition: "PRISTINE", notes: null },
          },
        );
      }
    }

    const changes = Object.fromEntries(Object.entries(coins).filter(([, amount]) => amount > 0));
    if (Object.keys(changes).length) {
      const row = await this.states.lockForChange(tx, { characterId: character.id, campaignId: character.campaignId });
      await this.states.update(tx, {
        characterId: character.id,
        state: { ...row.state, coins: changeCoins(row.state.coins, changes) },
        actorId: input.actorId,
      });
    }
  }

  /**
   * Who runs a character's inventory: game master, editors and administrators every character's,
   * the player their own while the campaign's `playerRights.manageInventory` allows it. Archived
   * characters keep their items unchanged (409). Before the action, since it reads the settings.
   */
  async assertMayChange(access: ContentAccess, found: CharacterWithAsset, db: AppDatabase): Promise<void> {
    if (found.asset.status === "ARCHIVED") throw archivedConflict();
    if (access.isFullView) return;

    if (found.character.playerId !== access.viewer.actorId) {
      throw new ForbiddenError("Only the character's player and the game master run its inventory", { reason: "notOwner" });
    }

    if (!(await this.settings.playerRights(found.character.campaignId, db)).manageInventory) {
      throw new ForbiddenError("Players don't run their characters' inventory in this campaign", { reason: "manageInventory" });
    }
  }

  /**
   * An item of the compendium into the character's hands: one stack, which the items module checks
   * (only stackable items have several pieces). The item must be one the campaign's compendium shows
   * the writer, so players add only what is released to them.
   */
  async add(scope: ActionScope, access: ContentAccess, found: CharacterWithAsset, command: AddInventoryItemDto): Promise<void> {
    const tx = scope.tx;
    if (await this.states.isArchived(tx, found.asset.id)) throw archivedConflict();

    const item = await this.items.service.findByAsset(tx, command.itemAssetId);
    await access.require("CATALOG", item?.asset, "Item not found");
    await this.requireBase(access, command.baseItemAssetId, tx);

    await this.items.instances.create(
      scope,
      { campaignId: found.character.campaignId },
      {
        itemDefinitionAssetId: command.itemAssetId,
        baseItemAssetId: command.baseItemAssetId,
        quantity: command.quantity,
        customName: command.customName,
        ownerType: "ACTOR",
        ownerAssetId: found.asset.id,
        state: { condition: "PRISTINE", notes: null },
      },
    );
  }

  /**
   * Items a new character had before, from what the campaign's compendium shows the writer: one
   * stack each, or every piece by itself where the item doesn't stack. Attuned are the marked ones
   * the item allows, one copy each, up to the limit.
   */
  async takeOver(scope: ActionScope, access: ContentAccess, found: CharacterWithAsset, carried: CarriedOverDto["items"]): Promise<void> {
    const definitions = await this.items.service.findByAssetIds(scope.tx, [...new Set(carried.map((item) => item.itemAssetId))]);
    const readable = await access.readableIds("CATALOG", [...definitions.values()].map((row) => row.asset));
    const attuned = new Set<string>();

    const pieces = carried.flatMap((item) => {
      const definition = definitions.get(item.itemAssetId)?.item;
      if (!definition || !readable.has(item.itemAssetId)) throw new NotFoundError("Item not found", { itemAssetId: item.itemAssetId });
      if (definition.isStackable) return [{ ...item, definition }];
      if (item.quantity > SINGLE_PIECES_MAX) throw tooManyPieces();
      return Array.from({ length: item.quantity }, () => ({ ...item, quantity: 1, definition }));
    });
    if (pieces.length > SINGLE_PIECES_MAX) throw tooManyPieces();

    for (const { definition, ...piece } of pieces) {
      const attune =
        piece.attuned &&
        piece.quantity === 1 &&
        definition.attunementMode !== "NONE" &&
        !attuned.has(piece.itemAssetId) &&
        attuned.size < ATTUNEMENT_LIMIT;
      if (attune) attuned.add(piece.itemAssetId);

      await this.items.instances.create(
        scope,
        { campaignId: found.character.campaignId },
        {
          itemDefinitionAssetId: piece.itemAssetId,
          baseItemAssetId: null,
          quantity: piece.quantity,
          customName: null,
          ownerType: "ACTOR",
          ownerAssetId: found.asset.id,
          state: { condition: "PRISTINE", notes: null },
        },
        { equipped: piece.equipped, attuned: attune, quickAccess: piece.quickAccess },
      );
    }
  }

  /**
   * One change of an item the character holds; the items module checks its rules and the version
   * (412). An item of another owner is 404. `IDENTIFY` (game master and editors) lets the
   * character's player know the item.
   */
  async change(
    scope: ActionScope,
    access: ContentAccess,
    found: CharacterWithAsset,
    instanceId: string,
    command: ChangeInventoryItemDto,
  ): Promise<void> {
    const tx = scope.tx;
    if (await this.states.isArchived(tx, found.asset.id)) throw archivedConflict();

    const path = { campaignId: found.character.campaignId, instanceId };
    const row = await this.items.instances.requireInstance(tx, path);
    if (row.ownerAssetId !== found.asset.id) throw new NotFoundError("Item instance not found");

    const { instances } = this.items;

    switch (command.action) {
      case "EQUIP":
        await instances.equip(scope, path, { equipped: command.equipped, expectedVersion: command.expectedVersion });
        return;
      case "ATTUNE":
        await instances.attune(scope, path, { attuned: command.attuned, expectedVersion: command.expectedVersion });
        return;
      case "QUANTITY":
        await instances.adjustQuantity(scope, path, { delta: command.delta, expectedVersion: command.expectedVersion });
        return;
      case "USE_CHARGES":
        await instances.spendCharge(scope, path, { amount: command.amount, expectedVersion: command.expectedVersion });
        return;
      case "SET_CHARGES":
        await instances.update(scope, path, { currentCharges: command.current, expectedVersion: command.expectedVersion });
        return;
      case "RENAME":
        await instances.update(scope, path, { customName: command.customName, expectedVersion: command.expectedVersion });
        return;
      case "QUICK_ACCESS":
        await instances.update(scope, path, { quickAccess: command.place, expectedVersion: command.expectedVersion });
        return;
      case "BASE":
        await this.requireBase(access, command.baseItemAssetId, tx);
        await instances.update(scope, path, { baseItemAssetId: command.baseItemAssetId, expectedVersion: command.expectedVersion });
        return;
      case "REMOVE":
        await instances.delete(scope, path, command.expectedVersion);
        return;
      case "GIVE": {
        const target = await this.characters.findById(tx, command.characterId);
        if (!target || target.character.campaignId !== found.character.campaignId || target.character.id === found.character.id) {
          throw new NotFoundError("Character not found");
        }
        if (await this.states.isArchived(tx, target.asset.id)) throw archivedConflict();
        await instances.transfer(scope, path, {
          ownerType: "ACTOR",
          ownerAssetId: target.asset.id,
          quantity: command.quantity,
          expectedVersion: command.expectedVersion,
        });
        scope.emit(
          chronicledEvent(
            CHRONICLED_EVENTS.itemGiven,
            found.character.campaignId,
            {
              kind: "ITEM",
              code: "item.given",
              // The item's name comes from its asset as far as the reader knows it; unknown otherwise.
              params: { itemAssetId: row.itemAssetId, quantity: command.quantity ?? row.quantity, toAssetId: target.asset.id },
              subjectAssetId: found.asset.id,
              visibility: "PLAYERS",
            },
            { instanceId },
          ),
        );
        return;
      }
      case "IDENTIFY": {
        const playerId = found.character.playerId;
        if (!playerId) throw new ConflictError("The character has no player who could know the item", { reason: "noPlayer" });
        const current = (await instances.knowledgeOf(tx, [instanceId])).get(instanceId)?.find((entry) => entry.userId === playerId);
        await instances.identify(scope, path, {
          userId: playerId,
          knowledgeLevel: "IDENTIFIED",
          knownName: null,
          knownDescription: null,
          ...(current ? { expectedVersion: current.version } : {}),
        });
        return;
      }
    }
  }

  /** A base is chosen from what the campaign's compendium shows the writer. */
  private async requireBase(access: ContentAccess, baseItemAssetId: string | null, db: AppDatabase): Promise<void> {
    if (baseItemAssetId === null) return;
    await access.require("CATALOG", (await this.items.service.findByAsset(db, baseItemAssetId))?.asset, "Item not found");
  }

  async present(
    access: ContentAccess,
    computed: ResolvedCharacter,
    db: AppDatabase,
  ): Promise<{ inventory: CharacterInventoryEntryDto[]; computed: ResolvedCharacter }> {
    const known = await this.knownItems(access, computed.items, db);
    const inventory = computed.items.flatMap(({ row, found, base }): CharacterInventoryEntryDto[] => {
      if (!found) return [];
      const looks = withBaseItem(found.item, base?.item ?? null);
      const identified = known.identified.has(row.id);
      const choosesBase = identified && found.item.baseItem !== null;
      const knownName = known.names.get(row.id) ?? null;

      return [
        {
          id: row.id,
          version: row.version,
          identified,
          itemAssetId: identified ? row.itemAssetId : null,
          name: identified ? (row.customName ?? found.asset.title) : knownName,
          customName: identified ? row.customName : null,
          category: looks.category,
          choosesBase,
          baseItem: choosesBase && base ? { assetId: base.asset.id, name: base.asset.title } : null,
          weight: looks.weight,
          stackable: found.item.isStackable,
          quantity: row.quantity,
          condition: row.condition,
          equipped: row.equipped,
          attuned: row.attuned,
          quickAccess: row.quickAccess,
          attunementRequired: identified && found.item.attunementMode === "REQUIRED",
          magical: identified && found.item.isMagical,
          currentCharges: identified ? row.currentCharges ?? found.item.chargesMaximum : null,
          chargesMaximum: identified ? found.item.chargesMaximum : null,
          notes: row.notes,
        },
      ];
    });

    if (known.identified.size === computed.items.length) return { inventory, computed };

    const unknownAssets = new Set(computed.items.filter(({ row }) => !known.identified.has(row.id)).map(({ row }) => row.itemAssetId));
    const shownName = new Map(inventory.map((entry) => [entry.id, entry.name]));

    return {
      inventory,
      computed: {
        ...computed,
        attacks: computed.attacks.map((attack) =>
          known.identified.has(attack.instanceId)
            ? attack
            : { ...attack, itemAssetId: null, name: shownName.get(attack.instanceId) ?? null },
        ),
        itemSpells: computed.itemSpells.filter((spell) => known.identified.has(spell.instanceId)),
        features: computed.features.filter((feature) => feature.source !== "ITEM" || !unknownAssets.has(feature.sourceAssetId)),
      },
    };
  }

  /** Which held items the reader identified, and the names they know the others by. */
  private async knownItems(
    access: ContentAccess,
    items: readonly HeldItem[],
    db: AppDatabase,
  ): Promise<{ identified: Set<string>; names: Map<string, string | null> }> {
    if (access.isFullView) return { identified: new Set(items.map(({ row }) => row.id)), names: new Map() };

    const assets = items.flatMap(({ found }) => (found ? [found.asset] : []));
    const readable = await access.readableIds("CATALOG", assets);
    const knowledge = await this.items.instances.knowledgeOf(db, items.map(({ row }) => row.id));
    const identified = new Set<string>();
    const names = new Map<string, string | null>();

    for (const { row } of items) {
      const known = effectiveKnowledge(knowledge.get(row.id) ?? [], access.viewer.actorId);
      if (readable.has(row.itemAssetId) || known?.knowledgeLevel === "IDENTIFIED") identified.add(row.id);
      else names.set(row.id, known?.knownName ?? null);
    }

    return { identified, names };
  }
}
