import type { LetterKind } from "@/core/letters";
import type { FrontendModule, NavItem } from "@/core/modules";
import { CORE_REALTIME_HANDLERS, type RealtimeHandler } from "@/core/realtime/handlers";
import { assetLinksModule } from "@/modules/asset-links";
import { authModule } from "@/modules/auth";
import { campaignInvitationsModule } from "@/modules/campaign-invitations";
import { campaignMembershipsModule } from "@/modules/campaign-memberships";
import { campaignSettingsModule } from "@/modules/campaign-settings";
import { charactersModule } from "@/modules/characters";
import { campaignsModule } from "@/modules/campaigns";
import { contactModule } from "@/modules/contact";
import { feedbackModule } from "@/modules/feedback";
import { audioModule } from "@/modules/audio";
import { campaignStateModule } from "@/modules/campaign-state";
import { contentSharesModule } from "@/modules/content-shares";
import { itemsModule } from "@/modules/items";
import { guidesModule } from "@/modules/guides";
import { landingModule } from "@/modules/landing";
import { legalModule } from "@/modules/legal";
import { locationsModule } from "@/modules/locations";
import { notesModule } from "@/modules/notes";
import { npcsModule } from "@/modules/npcs";
import { factionsModule } from "@/modules/factions";
import { monstersModule } from "@/modules/monsters";
import { questsModule } from "@/modules/quests";
import { gameTableModule } from "@/modules/game-table";
import { sessionsModule } from "@/modules/sessions";
import { chronicleModule } from "@/modules/chronicle";
import { rulesetModule } from "@/modules/ruleset";
import { encountersModule } from "@/modules/encounters";
import { storylinesModule } from "@/modules/storylines";
import { reputationModule } from "@/modules/reputation";
import { notificationsModule } from "@/modules/notifications";
import { subscriptionsModule } from "@/modules/subscriptions";
import { importExportModule } from "@/modules/import-export";
import { marketplaceModule } from "@/modules/marketplace";
import { officialModule } from "@/modules/official";
import { searchModule } from "@/modules/search";
import { backgroundsModule } from "@/modules/backgrounds";
import { classesModule } from "@/modules/classes";
import { featsModule } from "@/modules/feats";
import { featuresModule } from "@/modules/features";
import { speciesModule } from "@/modules/species";
import { spellsModule } from "@/modules/spells";
import { usersModule } from "@/modules/users";

/** Every frontend module of the app; router and navigation are built from this list. */
export const frontendModules: readonly FrontendModule[] = [landingModule, guidesModule, authModule, legalModule, contactModule, campaignsModule, campaignMembershipsModule, campaignInvitationsModule, campaignSettingsModule, assetLinksModule, contentSharesModule, notesModule, locationsModule, npcsModule, factionsModule, monstersModule, storylinesModule, campaignStateModule, audioModule, questsModule, encountersModule, reputationModule, charactersModule, sessionsModule, gameTableModule, chronicleModule, rulesetModule, itemsModule, spellsModule, classesModule, speciesModule, backgroundsModule, featsModule, featuresModule, usersModule, subscriptionsModule, feedbackModule, notificationsModule, importExportModule, marketplaceModule, officialModule, searchModule];

export function navItemsOf(modules: readonly FrontendModule[]): NavItem[] {
  return modules.flatMap((module) => module.nav ?? []);
}

export function letterKindsOf(modules: readonly FrontendModule[]): LetterKind[] {
  return modules.flatMap((module) => module.letters ?? []);
}

export function realtimeHandlersOf(modules: readonly FrontendModule[]): RealtimeHandler[] {
  return [...CORE_REALTIME_HANDLERS, ...modules.flatMap((module) => module.realtime ?? [])];
}
