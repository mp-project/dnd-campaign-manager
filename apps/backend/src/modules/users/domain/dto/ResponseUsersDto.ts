import { z } from "zod";

import { isoDateTimeDto, uuidDto } from "#core/http/dto";
import { TERMS_VERSION } from "#core/legal/terms";
import {
  UserBaseSchema,
  UserSettingsBaseSchema,
} from "#src/modules/users/domain/dto/BaseUsersDto";
import { notificationChannelsOf } from "#src/modules/users/domain/NotificationChannels";
import type {
  UserAggregate,
  UserSettingsRow,
} from "#src/modules/users/domain/repository/UsersRepository";

/**
 * Locale and timezone keep looser rules than the input: a stored timezone that a later runtime no
 * longer knows must not make `/me` fail.
 */
const ResponseUserSettingsSchema = UserSettingsBaseSchema.extend({
  locale: z.string().min(2).max(12),
  timezone: z.string().min(1).max(80),
});

export const ResponseMeSchema = UserBaseSchema.pick({
  id: true,
  email: true,
  displayName: true,
  username: true,
  userTag: true,
  systemRole: true,
  status: true,
}).extend({
  emailVerificationRequiredCode: z.enum(["EMAIL_NOT_VERIFIED"]).nullable(),
  settings: ResponseUserSettingsSchema,
  /** The current terms of use and which version the account agreed to. */
  terms: z.strictObject({
    current: z.string(),
    acceptedVersion: z.string().nullable(),
    acceptedAt: isoDateTimeDto.nullable(),
  }),
  /** When the account closed the test-phase note shown after its first sign-in; null: still to show. */
  betaNoticeSeenAt: isoDateTimeDto.nullable(),
  effectiveGlobalPermissions: z.array(z.string().min(1)),
});

const ResponseMeCampaignItemSchema = z.strictObject({
  campaignId: uuidDto,
  role: z.enum(["OWNER", "EDITOR", "PLAYER"]),
  source: z.enum(["owned", "managed", "joined"]),
});

export const ResponseMeCampaignOverviewSchema = z.strictObject({
  ownedOrManaged: z.array(ResponseMeCampaignItemSchema),
  joined: z.array(ResponseMeCampaignItemSchema),
});

export type ResponseMeDto = z.infer<typeof ResponseMeSchema>;
export type ResponseMeCampaignOverviewDto = z.infer<typeof ResponseMeCampaignOverviewSchema>;

function toUserSettingsResponse(settings: UserSettingsRow) {
  return {
    locale: settings.locale,
    timezone: settings.timezone,
    reducedMotion: settings.reducedMotion,
    fontScale: settings.fontScale,
    sidebarCollapsed: settings.sidebarCollapsed,
    seasonalDecor: settings.seasonalDecor,
    notificationChannels: notificationChannelsOf(settings.notificationChannels),
  };
}

export function toMeResponse(
  aggregate: UserAggregate,
  effectiveGlobalPermissions: string[],
): ResponseMeDto {
  const { user, settings } = aggregate;

  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    username: user.username,
    userTag: user.userTag,
    systemRole: user.systemRole,
    status: user.status,
    emailVerificationRequiredCode: user.emailVerifiedAt ? null : "EMAIL_NOT_VERIFIED",
    settings: toUserSettingsResponse(settings),
    terms: { current: TERMS_VERSION, acceptedVersion: user.termsAcceptedVersion, acceptedAt: user.termsAcceptedAt?.toISOString() ?? null },
    betaNoticeSeenAt: user.betaNoticeSeenAt?.toISOString() ?? null,
    effectiveGlobalPermissions,
  };
}
