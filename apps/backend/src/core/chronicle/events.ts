import { randomUUID } from "node:crypto";

import type { ChronicleFact, ChroniclePayload } from "#core/chronicle/fact";
import type { DomainEvent, EmittedEvent } from "#core/events/DomainEvent";

/**
 * The domain events the chronicle records, each carrying a `chronicle` fact in its payload
 * (`ChroniclePayload`). The emitting modules name them through this list, the chronicle's durable
 * handler listens to all of them, so neither knows the other.
 */
export const CHRONICLED_EVENTS = {
  questStateChanged: "quests.quest.stateChanged",
  encounterStateChanged: "encounters.encounter.stateChanged",
  experienceAwarded: "characters.character.experienceAwarded",
  milestoneReached: "characters.character.milestoneReached",
  levelRaised: "characters.character.levelRaised",
  characterStateChanged: "characters.character.stateChanged",
  itemGiven: "characters.item.given",
  reputationBooked: "reputation.entry.booked",
  contentShared: "content-shares.share.revealed",
  secretRevealed: "content.secret.revealed",
  attitudeChanged: "npcs.npc.attitudeChanged",
  sceneEntered: "game-table.scene.entered",
  locationEntered: "game-table.location.entered",
} as const;

export const CHRONICLED_EVENT_NAMES = [
  CHRONICLED_EVENTS.questStateChanged,
  CHRONICLED_EVENTS.encounterStateChanged,
  CHRONICLED_EVENTS.experienceAwarded,
  CHRONICLED_EVENTS.milestoneReached,
  CHRONICLED_EVENTS.levelRaised,
  CHRONICLED_EVENTS.characterStateChanged,
  CHRONICLED_EVENTS.itemGiven,
  CHRONICLED_EVENTS.reputationBooked,
  CHRONICLED_EVENTS.contentShared,
  CHRONICLED_EVENTS.secretRevealed,
  CHRONICLED_EVENTS.attitudeChanged,
  CHRONICLED_EVENTS.sceneEntered,
  CHRONICLED_EVENTS.locationEntered,
] as const;

type ChronicledEventName = (typeof CHRONICLED_EVENT_NAMES)[number];

/** An event for `scope.emit` (or the outbox) that the chronicle records; `ids` name the module's own rows. */
export function chronicledEvent(
  name: ChronicledEventName,
  campaignId: string,
  chronicle: ChronicleFact,
  ids: Readonly<Record<string, string>> = {},
): EmittedEvent<DomainEvent<ChronicledEventName, ChroniclePayload & Readonly<Record<string, unknown>>>> {
  return { name, campaignId, payload: { ...ids, chronicle } };
}

/**
 * The same as a whole domain event, for writes without history: they `record` it in the outbox in
 * their own transaction (the durable handler then writes the entry).
 */
export function chronicledDomainEvent(
  event: ReturnType<typeof chronicledEvent>,
  actorId: string | null,
  occurredAt: Date = new Date(),
): DomainEvent {
  return { ...event, id: randomUUID(), occurredAt, actorId };
}
