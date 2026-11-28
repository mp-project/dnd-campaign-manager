export { usersModule } from "#src/modules/users/Setup";
export {
  USERS_MODULE_DEPENDENCIES,
  type UsersModuleDependencies,
} from "#src/modules/users/Setup";
export { usersPermissionDefinitions } from "#src/modules/users/permissions/UsersPermissions";
export {
  userSettings,
  users,
  userStatusEnum,
  userSystemRoleEnum,
} from "#src/modules/users/domain/entities/UsersTable";
export { UsersRepository } from "#src/modules/users/domain/repository/UsersRepository";
export { UsersService, type MessageRecipient } from "#src/modules/users/service/UsersService";
export {
  NOTIFICATION_PREFERENCE_KINDS,
  type NotificationChannels,
  type NotificationPreferenceKind,
} from "#src/modules/users/domain/NotificationChannels";
