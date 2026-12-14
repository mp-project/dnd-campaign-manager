export {
  ACTORS_MODULE_DEPENDENCIES,
  actorsModule,
  type ActorsModuleDependencies,
} from "#src/modules/actors/Setup";
export {
  type ResponseStatBlockDto,
  type ResponseTraitDto,
  ResponseTraitSchema,
  ResponseStatBlockSchema,
  StatBlockChangeSchema,
  StatBlockSchema,
} from "#src/modules/actors/domain/dto/StatBlockDto";
export type { ActorRow } from "#src/modules/actors/domain/repository/ActorsRepository";
export type { ActorsService } from "#src/modules/actors/service/ActorsService";
export { ACTOR_ENTITY_TYPE } from "#src/modules/actors/history/TrackedActor";
export { statBlockOfRecord } from "#src/modules/actors/domain/statBlockOfRecord";
