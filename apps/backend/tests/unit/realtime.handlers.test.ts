import type { HistoryChangedEvent } from "#core/history/events";
import type { RealtimeBroker } from "#core/realtime/index";
import { PublishAccountChangesHandler } from "#src/modules/auth/events/PublishAccountChangesHandler";
import { PublishBackgroundChangesHandler } from "#src/modules/backgrounds/events/PublishBackgroundChangesHandler";
import { PublishSpeciesChangesHandler } from "#src/modules/species/events/PublishSpeciesChangesHandler";
import { PublishCampaignChangesHandler } from "#src/modules/campaigns/events/PublishCampaignChangesHandler";
import type { ContentShareChangedEvent } from "#src/modules/content-shares/events/ContentShareChangedEvent";
import { PublishShareChangesHandler } from "#src/modules/content-shares/events/PublishShareChangesHandler";
import { PublishFeatChangesHandler } from "#src/modules/feats/events/PublishFeatChangesHandler";
import { eventNamesOf } from "#core/events/EventHandler";
import { PublishCharacterChangesHandler } from "#src/modules/characters/events/PublishCharacterChangesHandler";
import { PublishFeatureChangesHandler } from "#src/modules/features/events/PublishFeatureChangesHandler";
import { PublishItemChangesHandler } from "#src/modules/items/events/PublishItemChangesHandler";
import { PublishSpellChangesHandler } from "#src/modules/spells/events/PublishSpellChangesHandler";

const CAMPAIGN = "11111111-1111-4111-8111-111111111111";

function recordingBroker() {
  const broker = {
    invalidate: jest.fn(),
    disconnectUser: jest.fn(),
    leaveCampaign: jest.fn(),
    close: jest.fn(),
  } satisfies RealtimeBroker;

  return broker;
}

function historyEvent(entityType: string, fields: string[], campaignId: string | null): HistoryChangedEvent {
  return {
    id: "e1",
    name: `history.${entityType}.changed`,
    occurredAt: new Date(),
    campaignId,
    actorId: "admin",
    payload: {
      eventId: "e1",
      actionId: "a1",
      action: `${entityType}.update`,
      change: "updated",
      entityType,
      entityId: "entity-1",
      entityVersion: 2,
      campaignId,
      actorId: "admin",
      fields,
      kind: null,
    },
  };
}

describe("realtime handlers", () => {
  it("end an account's connections when its status or system role changes", async () => {
    const broker = recordingBroker();
    const handler = new PublishAccountChangesHandler(broker);

    await handler.handle(historyEvent("user", ["status"], null));
    await handler.handle(historyEvent("user", ["systemRole"], null));
    await handler.handle(historyEvent("user", ["displayName"], null));

    expect(broker.disconnectUser).toHaveBeenCalledTimes(2);
    expect(broker.disconnectUser).toHaveBeenCalledWith("entity-1");
    expect(broker.invalidate).toHaveBeenCalledTimes(1);
    expect(broker.invalidate).toHaveBeenCalledWith(
      { kind: "user", userId: "entity-1" },
      { resource: "account", campaignId: null },
    );
  });

  it("tell every member of the campaign when it changes", async () => {
    const broker = recordingBroker();

    await new PublishCampaignChangesHandler(broker).handle(historyEvent("campaign", ["name"], CAMPAIGN));

    expect(broker.invalidate).toHaveBeenCalledWith(
      { kind: "campaignMembers", campaignId: CAMPAIGN },
      { resource: "campaign", campaignId: CAMPAIGN, ids: [CAMPAIGN] },
    );
  });

  it("tell the campaign about changed shares without naming them", async () => {
    const broker = recordingBroker();
    const handler = new PublishShareChangesHandler(broker);
    const created: ContentShareChangedEvent = {
      id: "e2",
      name: "content-shares.share.created",
      occurredAt: new Date(),
      campaignId: CAMPAIGN,
      actorId: "gm",
      payload: { shareId: "share-1" },
    };

    await handler.handle(created);
    await handler.handle(historyEvent("asset", ["status"], CAMPAIGN));
    // Renaming content ends no share; global content has no campaign.
    await handler.handle(historyEvent("asset", ["name"], CAMPAIGN));
    await handler.handle(historyEvent("asset", ["status"], null));

    expect(broker.invalidate).toHaveBeenCalledTimes(2);
    expect(broker.invalidate).toHaveBeenNthCalledWith(
      1,
      { kind: "campaignMembers", campaignId: CAMPAIGN },
      { resource: "content-shares", campaignId: CAMPAIGN },
    );
  });

  it("tell the campaign about changed spells and spell lists without naming them", async () => {
    const broker = recordingBroker();
    const handler = new PublishSpellChangesHandler(broker);
    // An asset row of a content type, also changed by undoing in the history.
    const assetOf = (kind: string) => {
      const event = historyEvent("asset", ["releasedToPlayers"], CAMPAIGN);
      return { ...event, payload: { ...event.payload, kind, action: "history.revert" } };
    };

    await handler.handle(historyEvent("spell", ["level"], CAMPAIGN));
    await handler.handle(historyEvent("spellList", ["spellIds"], CAMPAIGN));
    await handler.handle(assetOf("SPELL_LIST"));
    // Other content's assets and global spells send nothing.
    await handler.handle(assetOf("NOTE"));
    await handler.handle(historyEvent("spell", ["level"], null));

    expect(broker.invalidate).toHaveBeenCalledTimes(3);
    expect(broker.invalidate).toHaveBeenCalledWith(
      { kind: "campaignMembers", campaignId: CAMPAIGN },
      { resource: "spells", campaignId: CAMPAIGN },
    );
  });

  it("tell the campaign about changed feats without naming them", async () => {
    const broker = recordingBroker();
    const handler = new PublishFeatChangesHandler(broker);
    // An asset row of a content type, also changed by undoing in the history.
    const assetOf = (kind: string) => {
      const event = historyEvent("asset", ["releasedToPlayers"], CAMPAIGN);
      return { ...event, payload: { ...event.payload, kind, action: "history.revert" } };
    };

    await handler.handle(historyEvent("feat", ["category"], CAMPAIGN));
    await handler.handle(assetOf("FEAT"));
    // Other content's assets and global feats send nothing.
    await handler.handle(assetOf("FEATURE"));
    await handler.handle(historyEvent("feat", ["category"], null));

    expect(broker.invalidate).toHaveBeenCalledTimes(2);
    expect(broker.invalidate).toHaveBeenCalledWith(
      { kind: "campaignMembers", campaignId: CAMPAIGN },
      { resource: "feats", campaignId: CAMPAIGN },
    );
  });

  it("tell the campaign about changed backgrounds without naming them", async () => {
    const broker = recordingBroker();
    const handler = new PublishBackgroundChangesHandler(broker);
    // An asset row of a content type, also changed by undoing in the history.
    const assetOf = (kind: string) => {
      const event = historyEvent("asset", ["releasedToPlayers"], CAMPAIGN);
      return { ...event, payload: { ...event.payload, kind, action: "history.revert" } };
    };

    await handler.handle(historyEvent("background", ["abilityRule"], CAMPAIGN));
    await handler.handle(assetOf("BACKGROUND"));
    // Other content's assets and global backgrounds send nothing.
    await handler.handle(assetOf("FEAT"));
    await handler.handle(historyEvent("background", ["abilityRule"], null));

    expect(broker.invalidate).toHaveBeenCalledTimes(2);
    expect(broker.invalidate).toHaveBeenCalledWith(
      { kind: "campaignMembers", campaignId: CAMPAIGN },
      { resource: "backgrounds", campaignId: CAMPAIGN },
    );
  });

  it("tell the campaign about changed items without naming them", async () => {
    const broker = recordingBroker();
    const handler = new PublishItemChangesHandler(broker);
    const assetOf = (kind: string) => {
      const event = historyEvent("asset", ["releasedToPlayers"], CAMPAIGN);
      return { ...event, payload: { ...event.payload, kind, action: "history.revert" } };
    };

    await handler.handle(historyEvent("item", ["rarity"], CAMPAIGN));
    await handler.handle(assetOf("ITEM"));
    // Other content's assets and global items send nothing.
    await handler.handle(assetOf("SPELL"));
    await handler.handle(historyEvent("item", ["rarity"], null));

    expect(broker.invalidate).toHaveBeenCalledTimes(2);
    expect(broker.invalidate).toHaveBeenCalledWith(
      { kind: "campaignMembers", campaignId: CAMPAIGN },
      { resource: "items", campaignId: CAMPAIGN },
    );
  });

  it("tell the campaign about changed features without naming them", async () => {
    const broker = recordingBroker();
    const handler = new PublishFeatureChangesHandler(broker);
    const assetOf = (kind: string) => {
      const event = historyEvent("asset", ["status"], CAMPAIGN);
      return { ...event, payload: { ...event.payload, kind } };
    };

    await handler.handle(historyEvent("feature", ["effects"], CAMPAIGN));
    await handler.handle(assetOf("FEATURE"));
    await handler.handle(assetOf("FEAT"));
    await handler.handle(historyEvent("feature", ["effects"], null));

    expect(broker.invalidate).toHaveBeenCalledTimes(2);
    expect(broker.invalidate).toHaveBeenCalledWith(
      { kind: "campaignMembers", campaignId: CAMPAIGN },
      { resource: "features", campaignId: CAMPAIGN },
    );
  });

  it("reload characters and items when an item is identified for a player", () => {
    const broker = recordingBroker();

    for (const handler of [new PublishItemChangesHandler(broker), new PublishCharacterChangesHandler(broker)]) {
      expect(eventNamesOf(handler)).toContain("history.itemInstanceKnowledge.changed");
    }
  });

  it("tell the campaign about changed species and variants without naming them", async () => {
    const broker = recordingBroker();
    const handler = new PublishSpeciesChangesHandler(broker);
    // An asset row of a content type, also changed by undoing in the history.
    const assetOf = (kind: string) => {
      const event = historyEvent("asset", ["releasedToPlayers"], CAMPAIGN);
      return { ...event, payload: { ...event.payload, kind, action: "history.revert" } };
    };

    await handler.handle(historyEvent("species", ["sizeOptions"], CAMPAIGN));
    await handler.handle(historyEvent("speciesVariant", ["featureGrants"], CAMPAIGN));
    await handler.handle(assetOf("SPECIES_VARIANT"));
    // Other content's assets and global species send nothing.
    await handler.handle(assetOf("FEAT"));
    await handler.handle(historyEvent("species", ["sizeOptions"], null));

    expect(broker.invalidate).toHaveBeenCalledTimes(3);
    expect(broker.invalidate).toHaveBeenCalledWith(
      { kind: "campaignMembers", campaignId: CAMPAIGN },
      { resource: "species", campaignId: CAMPAIGN },
    );
  });
});
