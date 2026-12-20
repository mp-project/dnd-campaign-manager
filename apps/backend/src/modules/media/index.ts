export {
  MEDIA_MODULE_DEPENDENCIES,
  mediaModule,
  type MediaModuleDependencies,
} from "#src/modules/media/Setup";
export { MEDIA_STATUSES } from "#src/modules/media/domain/entities/MediaTable";
export { ResponseMediaLinkSchema } from "#src/modules/media/domain/dto/MediaLinkDto";
export { ResponseAssetCoverSchema } from "#src/modules/media/domain/dto/AssetCoversDto";
export type { AssetMediaRow, MediaFileRow } from "#src/modules/media/domain/repository/MediaRepository";
