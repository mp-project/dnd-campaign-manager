import type { PermissionDefinition } from "#core/permissions/service";

export const SUBSCRIPTIONS_PERMISSIONS = {
  read: "subscriptions.read",
} as const;

export const SUBSCRIPTIONS_PERMISSION_KEYS = Object.values(SUBSCRIPTIONS_PERMISSIONS);

export const subscriptionsPermissionDefinitions: readonly PermissionDefinition[] = [
  { key: SUBSCRIPTIONS_PERMISSIONS.read, description: "Read the own plan and usage" },
];
