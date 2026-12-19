import type { PermissionDefinition } from "#core/permissions/service";

export const FEEDBACK_PERMISSIONS = {
  create: "feedback.create",
} as const;

export const FEEDBACK_PERMISSION_KEYS = Object.values(FEEDBACK_PERMISSIONS);

export const feedbackPermissionDefinitions: readonly PermissionDefinition[] = [
  { key: FEEDBACK_PERMISSIONS.create, description: "Report problems, send feedback and ask for help" },
];
