export {
  ITEMS_MODULE_DEPENDENCIES,
  itemsModule,
  type ItemsModuleDependencies,
} from "#src/modules/items/Setup";
export {
  itemCategoryEnum,
  itemCurrencyEnum,
  itemToolCategoryEnum,
} from "#src/modules/items/domain/entities/ItemsTable";
export type { ItemInstanceRow, ItemWithAsset } from "#src/modules/items/domain/repository/ItemsRepository";
export {
  itemCategoryProperty,
  type ResolvedItem,
  ItemsService,
  toolCategoryProperty,
} from "#src/modules/items/service/ItemsService";
export { withBaseItem } from "#src/modules/items/domain/BaseItem";
export { ATTUNEMENT_LIMIT, effectiveKnowledge } from "#src/modules/items/service/ItemInstancesService";
