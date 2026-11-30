import { AbstractEventHandler } from "#core/events/AbstractEventHandler";
import type { DomainEvent } from "#core/events/DomainEvent";
import { EventHandler, eventHandlerInfoOf, eventNamesOf } from "#core/events/EventHandler";
import { InProcessEventBus } from "#core/events/EventBus";
import { captureLogs } from "#test/helpers/logCapture";

function event(name: string, id = name): DomainEvent {
  return { id, name, occurredAt: new Date(), campaignId: null, actorId: null, payload: {} };
}

/** Records what it handles; one class per set of names, because names belong to the class. */
function recorder() {
  const seen: string[] = [];

  @EventHandler("items.instance.transferred", "history.*.changed")
  class Recorder extends AbstractEventHandler {
    async handle(handled: DomainEvent) {
      seen.push(handled.name);
    }
  }

  return { seen, handler: new Recorder() };
}

describe("@EventHandler", () => {
  it("stores the names on the class, without duplicates", () => {
    @EventHandler("notes.note.created", "notes.note.created", "notes.*.archived")
    class Probe extends AbstractEventHandler {
      async handle() {}
    }

    expect(eventNamesOf(new Probe())).toEqual(["notes.note.created", "notes.*.archived"]);
  });

  it("refuses invalid names when the class is declared", () => {
    expect(() => EventHandler("created")).toThrow(/Invalid event name 'created'/);
    expect(() => EventHandler("Notes.note.created")).toThrow(/Invalid event name/);
    expect(() => EventHandler("notes..created")).toThrow(/Invalid event name/);
  });
});

describe("InProcessEventBus", () => {
  it("refuses a handler without @EventHandler", () => {
    class Undecorated extends AbstractEventHandler {
      async handle() {}
    }

    expect(() => new InProcessEventBus().register(new Undecorated())).toThrow(
      /'Undecorated' has no @EventHandler/,
    );
  });

  it("refuses the same handler twice", () => {
    const bus = new InProcessEventBus();
    const { handler } = recorder();

    bus.register(handler);

    expect(() => bus.register(handler)).toThrow(/already registered/);
  });

  it("delivers exact names and one-segment wildcards only", async () => {
    const bus = new InProcessEventBus();
    const { seen, handler } = recorder();

    bus.register(handler);
    await bus.publish([
      event("items.instance.transferred"),
      event("items.instance.split"),
      event("history.note.changed"),
      event("history.note.sub.changed"),
      event("history.changed"),
    ]);

    expect(seen).toEqual(["items.instance.transferred", "history.note.changed"]);
  });

  it("reports a failing handler and still runs the others", async () => {
    const logs = captureLogs();
    const bus = new InProcessEventBus(logs.logger);
    const { seen, handler } = recorder();

    @EventHandler("history.*.changed")
    class Failing extends AbstractEventHandler {
      async handle(): Promise<void> {
        throw new Error("handler failed");
      }
    }

    bus.register(new Failing());
    bus.register(handler);

    await expect(bus.publish([event("history.note.changed", "e1")])).resolves.toBeUndefined();

    expect(seen).toEqual(["history.note.changed"]);
    expect(logs.find("Event handler failed")).toEqual([
      expect.objectContaining({
        context: expect.objectContaining({
          task: "events.handler",
          eventName: "history.note.changed",
          eventId: "e1",
          handler: "Failing",
        }),
      }),
    ]);
  });
});

describe("durable handlers", () => {
  function durable(seen: string[], fail = false) {
    @EventHandler("campaign-invitations.invitation.created", { durable: true })
    class NotifyInvited extends AbstractEventHandler {
      async handle(handled: DomainEvent) {
        if (fail) {
          throw new Error("mail server away");
        }
        seen.push(handled.id);
      }
    }

    return new NotifyInvited();
  }

  it("marks the class durable and keeps the names", () => {
    const handler = durable([]);

    expect(eventHandlerInfoOf(handler)).toEqual({
      names: ["campaign-invitations.invitation.created"],
      durable: true,
    });
    expect(eventHandlerInfoOf(recorder().handler)?.durable).toBe(false);
  });

  it("leaves durable handlers out of publish and runs them only by name", async () => {
    const seen: string[] = [];
    const bus = new InProcessEventBus();

    bus.register(durable(seen));
    await bus.publish([event("campaign-invitations.invitation.created", "e1")]);

    expect(seen).toEqual([]);
    expect(bus.durableHandlersFor("campaign-invitations.invitation.created")).toEqual([
      "NotifyInvited",
    ]);
    expect(bus.durableHandlersFor("notes.note.created")).toEqual([]);

    await bus.handleDurable(event("campaign-invitations.invitation.created", "e1"), "NotifyInvited");
    expect(seen).toEqual(["e1"]);
  });

  it("passes a failure of a durable handler on, so the queue tries again", async () => {
    const bus = new InProcessEventBus();

    bus.register(durable([], true));

    await expect(
      bus.handleDurable(event("campaign-invitations.invitation.created"), "NotifyInvited"),
    ).rejects.toThrow("mail server away");
    await expect(
      bus.handleDurable(event("campaign-invitations.invitation.created"), "Unknown"),
    ).rejects.toThrow(/No durable event handler 'Unknown'/);
  });

  it("refuses two durable handlers with the same class name", () => {
    const bus = new InProcessEventBus();

    bus.register(durable([]));

    expect(() => bus.register(durable([]))).toThrow(/Durable event handler 'NotifyInvited'/);
  });

  it("records nothing when no durable handler waits for the events", async () => {
    const bus = new InProcessEventBus();

    bus.register(recorder().handler);

    // No database access at all: the db would throw on any use.
    await bus.record({} as never, [event("items.instance.transferred")]);
  });
});
