import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import type { DomainEvent } from "#core/events/DomainEvent";
import { EventHandler } from "#core/events/EventHandler";
import type { RealtimeBroker } from "#core/realtime/index";

export const SCENE_EFFECT_APPLIED_EVENT = "game-table.effect.applied";

/** An effect of a scene was taken over: the other devices at the table mark it. */
@EventHandler(SCENE_EFFECT_APPLIED_EVENT)
export class PublishSceneEffectHandler extends AbstractEventHandler<DomainEvent> {
  constructor(private readonly realtime: RealtimeBroker) {
    super();
  }

  async handle({ campaignId }: DomainEvent): Promise<void> {
    if (campaignId) this.realtime.invalidate({ kind: "campaignEditors", campaignId }, { resource: "game-table", campaignId });
  }
}
