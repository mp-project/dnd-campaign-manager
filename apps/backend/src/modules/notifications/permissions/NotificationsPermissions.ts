import type { PermissionDefinition } from "#core/permissions/service";

export const NOTIFICATIONS_PERMISSIONS = {
  read: "notifications.read",
  update: "notifications.update",
  delete: "notifications.delete",
} as const;

export const NOTIFICATIONS_PERMISSION_KEYS = Object.values(NOTIFICATIONS_PERMISSIONS);

export const notificationsPermissionDefinitions: readonly PermissionDefinition[] = [
  { key: NOTIFICATIONS_PERMISSIONS.read, description: "Read the own letters" },
  { key: NOTIFICATIONS_PERMISSIONS.update, description: "Read, archive and restore the own letters" },
  { key: NOTIFICATIONS_PERMISSIONS.delete, description: "Delete the own letters" },
];
