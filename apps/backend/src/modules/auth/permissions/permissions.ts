import { ACCOUNT_DELETION_PERMISSION_KEYS } from "#src/modules/account-deletion/permissions/AccountDeletionPermissions";
import { RULESET_PERMISSION_KEYS } from "#src/modules/ruleset/permissions/RulesetPermissions";
import {
  CAMPAIGNS_PERMISSION_KEYS,
  CAMPAIGNS_USER_PERMISSION_KEYS,
} from "#src/modules/campaigns/permissions/CampaignsPermissions";
import {
  CAMPAIGN_MEMBERSHIP_PERMISSION_KEYS,
  CAMPAIGN_MEMBERSHIP_USER_PERMISSION_KEYS,
} from "#src/modules/campaign-memberships/permissions/CampaignMembershipsPermissions";
import {
  CAMPAIGN_INVITATION_PERMISSION_KEYS,
} from "#src/modules/campaign-invitations/permissions/CampaignInvitationsPermissions";
import { FEEDBACK_PERMISSION_KEYS } from "#src/modules/feedback/permissions/FeedbackPermissions";
import { NOTIFICATIONS_PERMISSION_KEYS } from "#src/modules/notifications/permissions/NotificationsPermissions";
import { SUBSCRIPTIONS_PERMISSION_KEYS } from "#src/modules/subscriptions/permissions/SubscriptionsPermissions";
import { CAMPAIGN_SETTINGS_PERMISSION_KEYS } from "#src/modules/campaign-settings/permissions/CampaignSettingsPermissions";
import {
  ASSETS_PERMISSION_KEYS,
  ASSETS_USER_PERMISSION_KEYS,
} from "#src/modules/assets/permissions/AssetsPermissions";
import {
  ASSET_LINKS_PERMISSION_KEYS,
  ASSET_LINKS_USER_PERMISSION_KEYS,
} from "#src/modules/asset-links/permissions/AssetLinksPermissions";
import {
  TAGS_PERMISSION_KEYS,
  TAGS_USER_PERMISSION_KEYS,
} from "#src/modules/tags/permissions/TagsPermissions";
import {
  MEDIA_PERMISSION_KEYS,
  MEDIA_USER_PERMISSION_KEYS,
} from "#src/modules/media/permissions/MediaPermissions";
import {
  CONTENT_SHARES_PERMISSION_KEYS,
  CONTENT_SHARES_USER_PERMISSION_KEYS,
} from "#src/modules/content-shares/permissions/ContentSharesPermissions";
import {
  NOTES_PERMISSION_KEYS,
  NOTES_USER_PERMISSION_KEYS,
} from "#src/modules/notes/permissions/NotesPermissions";
import { LOCATIONS_PERMISSION_KEYS } from "#src/modules/locations/permissions/LocationsPermissions";
import { NPCS_PERMISSION_KEYS } from "#src/modules/npcs/permissions/NpcsPermissions";
import { CHARACTERS_PERMISSION_KEYS } from "#src/modules/characters/permissions/CharactersPermissions";
import { FACTIONS_PERMISSION_KEYS } from "#src/modules/factions/permissions/FactionsPermissions";
import { ENCOUNTERS_PERMISSION_KEYS } from "#src/modules/encounters/permissions/EncountersPermissions";
import { STORYLINES_PERMISSION_KEYS } from "#src/modules/storylines/permissions/StorylinesPermissions";
import { QUESTS_PERMISSION_KEYS } from "#src/modules/quests/permissions/QuestsPermissions";
import { REPUTATION_PERMISSION_KEYS } from "#src/modules/reputation/permissions/ReputationPermissions";
import { CAMPAIGN_STATE_PERMISSION_KEYS } from "#src/modules/campaign-state/permissions/CampaignStatePermissions";
import { MARKETPLACE_PERMISSION_KEYS } from "#src/modules/marketplace/permissions/MarketplacePermissions";
import { OFFICIAL_PERMISSION_KEYS } from "#src/modules/official/permissions/OfficialPermissions";
import { IMPORT_EXPORT_PERMISSION_KEYS } from "#src/modules/import-export/permissions/ImportExportPermissions";
import { MONSTERS_PERMISSION_KEYS } from "#src/modules/monsters/permissions/MonstersPermissions";
import { AUDIO_PERMISSION_KEYS } from "#src/modules/audio/permissions/AudioPermissions";
import { SESSIONS_PERMISSION_KEYS } from "#src/modules/sessions/permissions/SessionsPermissions";
import { CONTENT_FRAME_PERMISSION_KEYS } from "#src/modules/content-frame/permissions/ContentFramePermissions";
import { GAME_TABLE_PERMISSION_KEYS } from "#src/modules/game-table/permissions/GameTablePermissions";
import { CHRONICLE_PERMISSION_KEYS } from "#src/modules/chronicle/permissions/ChroniclePermissions";
import {
  FEATURES_PERMISSION_KEYS,
  FEATURES_USER_PERMISSION_KEYS,
} from "#src/modules/features/permissions/FeaturesPermissions";
import {
  CLASSES_PERMISSION_KEYS,
  CLASSES_USER_PERMISSION_KEYS,
} from "#src/modules/classes/permissions/ClassesPermissions";
import {
  SUBCLASSES_PERMISSION_KEYS,
  SUBCLASSES_USER_PERMISSION_KEYS,
} from "#src/modules/subclasses/permissions/SubclassesPermissions";
import {
  BACKGROUNDS_PERMISSION_KEYS,
  BACKGROUNDS_USER_PERMISSION_KEYS,
} from "#src/modules/backgrounds/permissions/BackgroundsPermissions";
import {
  SPECIES_PERMISSION_KEYS,
  SPECIES_USER_PERMISSION_KEYS,
} from "#src/modules/species/permissions/SpeciesPermissions";
import {
  FEATS_PERMISSION_KEYS,
  FEATS_USER_PERMISSION_KEYS,
} from "#src/modules/feats/permissions/FeatsPermissions";
import {
  SPELLS_PERMISSION_KEYS,
  SPELLS_USER_PERMISSION_KEYS,
} from "#src/modules/spells/permissions/SpellsPermissions";
import {
  ITEMS_PERMISSION_KEYS,
  ITEMS_USER_PERMISSION_KEYS,
} from "#src/modules/items/permissions/ItemsPermissions";
import {
  HISTORY_PERMISSION_KEYS,
  HISTORY_USER_PERMISSION_KEYS,
} from "#src/modules/history/permissions/HistoryPermissions";
import {
  USERS_PERMISSION_KEYS,
  USERS_SELF_SERVICE_PERMISSION_KEYS,
} from "#src/modules/users/permissions/UsersPermissions";

export const APPLICATION_USER_PERMISSIONS: readonly Permission[] = [
  ...USERS_SELF_SERVICE_PERMISSION_KEYS,
  ...ACCOUNT_DELETION_PERMISSION_KEYS,
  ...RULESET_PERMISSION_KEYS,
  ...CAMPAIGNS_USER_PERMISSION_KEYS,
  ...CAMPAIGN_MEMBERSHIP_USER_PERMISSION_KEYS,
  ...CAMPAIGN_INVITATION_PERMISSION_KEYS,
  ...NOTIFICATIONS_PERMISSION_KEYS,
  ...FEEDBACK_PERMISSION_KEYS,
  ...SUBSCRIPTIONS_PERMISSION_KEYS,
  ...CAMPAIGN_SETTINGS_PERMISSION_KEYS,
  ...ASSETS_USER_PERMISSION_KEYS,
  ...ASSET_LINKS_USER_PERMISSION_KEYS,
  ...TAGS_USER_PERMISSION_KEYS,
  ...MEDIA_USER_PERMISSION_KEYS,
  ...CONTENT_SHARES_USER_PERMISSION_KEYS,
  ...NOTES_USER_PERMISSION_KEYS,
  // Campaign roles decide (game master and editors write); every account may hold them.
  ...LOCATIONS_PERMISSION_KEYS,
  ...NPCS_PERMISSION_KEYS,
  ...CHARACTERS_PERMISSION_KEYS,
  ...FACTIONS_PERMISSION_KEYS,
  ...QUESTS_PERMISSION_KEYS,
  ...ENCOUNTERS_PERMISSION_KEYS,
  ...STORYLINES_PERMISSION_KEYS,
  ...REPUTATION_PERMISSION_KEYS,
  ...CAMPAIGN_STATE_PERMISSION_KEYS,
  ...IMPORT_EXPORT_PERMISSION_KEYS,
  ...MARKETPLACE_PERMISSION_KEYS,
  ...MONSTERS_PERMISSION_KEYS,
  ...AUDIO_PERMISSION_KEYS,
  ...SESSIONS_PERMISSION_KEYS,
  ...CHRONICLE_PERMISSION_KEYS,
  ...CONTENT_FRAME_PERMISSION_KEYS,
  ...GAME_TABLE_PERMISSION_KEYS,
  ...FEATURES_USER_PERMISSION_KEYS,
  ...CLASSES_USER_PERMISSION_KEYS,
  ...SUBCLASSES_USER_PERMISSION_KEYS,
  ...SPECIES_USER_PERMISSION_KEYS,
  ...FEATS_USER_PERMISSION_KEYS,
  ...SPELLS_USER_PERMISSION_KEYS,
  ...ITEMS_USER_PERMISSION_KEYS,
  ...BACKGROUNDS_USER_PERMISSION_KEYS,
  ...HISTORY_USER_PERMISSION_KEYS,
];

export const ALL_PERMISSIONS = [
  ...OFFICIAL_PERMISSION_KEYS,
  ...CAMPAIGNS_PERMISSION_KEYS,
  ...CAMPAIGN_MEMBERSHIP_PERMISSION_KEYS,
  ...CAMPAIGN_INVITATION_PERMISSION_KEYS,
  ...NOTIFICATIONS_PERMISSION_KEYS,
  ...FEEDBACK_PERMISSION_KEYS,
  ...SUBSCRIPTIONS_PERMISSION_KEYS,
  ...CAMPAIGN_SETTINGS_PERMISSION_KEYS,
  ...USERS_PERMISSION_KEYS,
  ...ACCOUNT_DELETION_PERMISSION_KEYS,
  ...RULESET_PERMISSION_KEYS,
  ...ASSETS_PERMISSION_KEYS,
  ...ASSET_LINKS_PERMISSION_KEYS,
  ...TAGS_PERMISSION_KEYS,
  ...MEDIA_PERMISSION_KEYS,
  ...CONTENT_SHARES_PERMISSION_KEYS,
  ...NOTES_PERMISSION_KEYS,
  ...LOCATIONS_PERMISSION_KEYS,
  ...NPCS_PERMISSION_KEYS,
  ...CHARACTERS_PERMISSION_KEYS,
  ...FACTIONS_PERMISSION_KEYS,
  ...QUESTS_PERMISSION_KEYS,
  ...ENCOUNTERS_PERMISSION_KEYS,
  ...STORYLINES_PERMISSION_KEYS,
  ...REPUTATION_PERMISSION_KEYS,
  ...CAMPAIGN_STATE_PERMISSION_KEYS,
  ...IMPORT_EXPORT_PERMISSION_KEYS,
  ...MARKETPLACE_PERMISSION_KEYS,
  ...MONSTERS_PERMISSION_KEYS,
  ...AUDIO_PERMISSION_KEYS,
  ...SESSIONS_PERMISSION_KEYS,
  ...CHRONICLE_PERMISSION_KEYS,
  ...CONTENT_FRAME_PERMISSION_KEYS,
  ...GAME_TABLE_PERMISSION_KEYS,
  ...FEATURES_PERMISSION_KEYS,
  ...CLASSES_PERMISSION_KEYS,
  ...SUBCLASSES_PERMISSION_KEYS,
  ...SPECIES_PERMISSION_KEYS,
  ...FEATS_PERMISSION_KEYS,
  ...SPELLS_PERMISSION_KEYS,
  ...ITEMS_PERMISSION_KEYS,
  ...BACKGROUNDS_PERMISSION_KEYS,
  ...HISTORY_PERMISSION_KEYS,
] as const;

export type Permission = (typeof ALL_PERMISSIONS)[number];
