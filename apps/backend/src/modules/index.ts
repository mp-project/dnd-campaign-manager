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
import { campaignMembershipsModule } from "#src/modules/campaign-memberships/index";
import { campaignInvitationsModule } from "#src/modules/campaign-invitations/index";
import { campaignSettingsModule } from "#src/modules/campaign-settings/index";
import { searchModule } from "#src/modules/search/index";
import { assetsModule } from "#src/modules/assets/index";
import { assetLinksModule } from "#src/modules/asset-links/index";
import { tagsModule } from "#src/modules/tags/index";
import { mediaModule } from "#src/modules/media/index";
import { contentSharesModule } from "#src/modules/content-shares/index";
import { notesModule } from "#src/modules/notes/index";
import { featuresModule } from "#src/modules/features/index";
import { classesModule } from "#src/modules/classes/index";
import { speciesModule } from "#src/modules/species/index";
import { featsModule } from "#src/modules/feats/index";
import { itemsModule } from "#src/modules/items/index";
import { spellsModule } from "#src/modules/spells/index";
import { subclassesModule } from "#src/modules/subclasses/index";
import { backgroundsModule } from "#src/modules/backgrounds/index";
import { historyModule } from "#src/modules/history/index";
import { contactModule } from "#src/modules/contact/index";
import { notificationsModule } from "#src/modules/notifications/index";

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
  rulesetModule,
  campaignsModule,
  campaignMembershipsModule,
  notificationsModule,
  campaignInvitationsModule,
  campaignSettingsModule,
  searchModule,
  assetsModule,
  assetLinksModule,
  tagsModule,
  mediaModule,
  contentSharesModule,
  notesModule,
  featuresModule,
  classesModule,
  subclassesModule,
  speciesModule,
  featsModule,
  spellsModule,
  itemsModule,
  backgroundsModule,
];

export async function registerAppModules(
  app: Parameters<AppModule["register"]>[0],
  container: AppContainer,
  modules: readonly AppModule[] = defaultAppModules,
): Promise<void> {
  await registerModules(app, container, modules);
}

export { assetLinksModule } from "#src/modules/asset-links/index";
export { assetsModule } from "#src/modules/assets/index";
export { authModule } from "#src/modules/auth/index";
export { historyModule } from "#src/modules/history/index";
export { contentSharesModule } from "#src/modules/content-shares/index";
export { campaignsModule } from "#src/modules/campaigns/index";
export { campaignMembershipsModule } from "#src/modules/campaign-memberships/index";
export { campaignInvitationsModule } from "#src/modules/campaign-invitations/index";
export { campaignSettingsModule } from "#src/modules/campaign-settings/index";
export { searchModule } from "#src/modules/search/index";
export { rulesetModule } from "#src/modules/ruleset/index";
export { mediaModule } from "#src/modules/media/index";
export { featuresModule } from "#src/modules/features/index";
export { classesModule } from "#src/modules/classes/index";
export { subclassesModule } from "#src/modules/subclasses/index";
export { speciesModule } from "#src/modules/species/index";
export { featsModule } from "#src/modules/feats/index";
export { spellsModule } from "#src/modules/spells/index";
export { itemsModule } from "#src/modules/items/index";
export { backgroundsModule } from "#src/modules/backgrounds/index";
export { notesModule } from "#src/modules/notes/index";
export { tagsModule } from "#src/modules/tags/index";
export { usersModule } from "#src/modules/users/index";
