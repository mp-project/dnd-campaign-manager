import type { AppModule } from "#core/app/moduleSystem";
import type { AppContainer } from "#core/app/container";
import {
  registerModules,
} from "#core/app/moduleSystem";
import {
  registerApiPingRoute,
} from "#core/http/systemRoutes";
import { authModule } from "#src/modules/auth/index";
import { rulesetModule } from "#src/modules/ruleset/index";
import { usersModule } from "#src/modules/users/index";
import { campaignsModule } from "#src/modules/campaigns/index";
import { importExportModule } from "#src/modules/import-export/index";
import { campaignMembershipsModule } from "#src/modules/campaign-memberships/index";
import { campaignInvitationsModule } from "#src/modules/campaign-invitations/index";
import { campaignSettingsModule } from "#src/modules/campaign-settings/index";
import { campaignStateModule } from "#src/modules/campaign-state/index";
import { searchModule } from "#src/modules/search/index";
import { assetsModule } from "#src/modules/assets/index";
import { assetLinksModule } from "#src/modules/asset-links/index";
import { tagsModule } from "#src/modules/tags/index";
import { mediaModule } from "#src/modules/media/index";
import { contentSharesModule } from "#src/modules/content-shares/index";
import { contentFrameModule } from "#src/modules/content-frame/index";
import { notesModule } from "#src/modules/notes/index";
import { locationsModule } from "#src/modules/locations/index";
import { npcsModule } from "#src/modules/npcs/index";
import { charactersModule } from "#src/modules/characters/index";
import { factionsModule } from "#src/modules/factions/index";
import { reputationModule } from "#src/modules/reputation/index";
import { questsModule } from "#src/modules/quests/index";
import { encountersModule } from "#src/modules/encounters/index";
import { storylinesModule } from "#src/modules/storylines/index";
import { actorsModule } from "#src/modules/actors/index";
import { monstersModule } from "#src/modules/monsters/index";
import { audioModule } from "#src/modules/audio/index";
import { sessionsModule } from "#src/modules/sessions/index";
import { gameTableModule } from "#src/modules/game-table/index";
import { chronicleModule } from "#src/modules/chronicle/index";
import { featuresModule } from "#src/modules/features/index";
import { classesModule } from "#src/modules/classes/index";
import { speciesModule } from "#src/modules/species/index";
import { featsModule } from "#src/modules/feats/index";
import { itemsModule } from "#src/modules/items/index";
import { spellsModule } from "#src/modules/spells/index";
import { subclassesModule } from "#src/modules/subclasses/index";
import { backgroundsModule } from "#src/modules/backgrounds/index";
import { historyModule } from "#src/modules/history/index";
import { feedbackModule } from "#src/modules/feedback/index";
import { contactModule } from "#src/modules/contact/index";
import { marketplaceModule } from "#src/modules/marketplace/index";
import { officialModule } from "#src/modules/official/index";
import { notificationsModule } from "#src/modules/notifications/index";
import { subscriptionsModule } from "#src/modules/subscriptions/index";
import { seasonalThemesModule } from "#src/modules/seasonal-themes/index";
import { accountDeletionModule } from "#src/modules/account-deletion/index";

export const systemModule: AppModule = {
  name: "system",
  dependencies: [],
  register: async (app) => {
    registerApiPingRoute(app);
  },
};

export const defaultAppModules: readonly AppModule[] = [
  systemModule,
  authModule,
  contactModule,
  historyModule,
  usersModule,
  subscriptionsModule,
  seasonalThemesModule,
  rulesetModule,
  campaignsModule,
  importExportModule,
  campaignMembershipsModule,
  notificationsModule,
  feedbackModule,
  campaignInvitationsModule,
  campaignSettingsModule,
  campaignStateModule,
  searchModule,
  assetsModule,
  assetLinksModule,
  tagsModule,
  mediaModule,
  contentSharesModule,
  notesModule,
  locationsModule,
  npcsModule,
  factionsModule,
  audioModule,
  reputationModule,
  questsModule,
  encountersModule,
  storylinesModule,
  contentFrameModule,
  actorsModule,
  monstersModule,
  featuresModule,
  classesModule,
  subclassesModule,
  speciesModule,
  featsModule,
  spellsModule,
  itemsModule,
  backgroundsModule,
  charactersModule,
  sessionsModule,
  chronicleModule,
  gameTableModule,
  marketplaceModule,
  officialModule,
  accountDeletionModule,
];

export async function registerAppModules(
  app: Parameters<AppModule["register"]>[0],
  container: AppContainer,
  modules: readonly AppModule[] = defaultAppModules,
): Promise<void> {
  await registerModules(app, container, modules);
}
