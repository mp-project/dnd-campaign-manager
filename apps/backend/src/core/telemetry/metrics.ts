import { metrics, type Attributes, type BatchObservableCallback, type Observable } from "@opentelemetry/api";

import { warnFallback } from "#core/log/warnFallback";

/**
 * The app's own metrics, defined once here (names `questaria.<area>.<what>`), exported with the
 * SDK's (HTTP, database pool, Node runtime) to Grafana. Without a started SDK the API hands out
 * no-op instruments, so recording costs nothing in tests and without `OTEL_EXPORTER_OTLP_ENDPOINT`.
 * Attributes are a few fixed words (outcome, kind, handler), never ids or values: each distinct
 * combination is its own series.
 *
 * Unlike tracing, the metrics API has no placeholder that binds later: this module must load after
 * the SDK started, as it does in every process (`--import instrumentation.js` starts it before the
 * app is imported).
 */
const meter = metrics.getMeter("questaria");

export const appMetrics = {
  realtime: {
    /** Open sockets of this gateway. */
    connections: meter.createUpDownCounter("questaria.realtime.connections", {
      description: "Open Socket.IO connections of this gateway",
      unit: "{connection}",
    }),
    /** Refused handshakes, by `code` (UNAUTHENTICATED, UNAVAILABLE). */
    refused: meter.createCounter("questaria.realtime.connections.refused", {
      description: "Refused Socket.IO handshakes",
      unit: "{connection}",
    }),
    /** Campaign joins, by `outcome` (joined, notFound, limited, failed). */
    joins: meter.createCounter("questaria.realtime.joins", {
      description: "campaign:join requests",
      unit: "{join}",
    }),
    /** Rooms of this gateway (users and campaigns), observed at export. */
    rooms: meter.createObservableGauge("questaria.realtime.rooms", {
      description: "Socket.IO rooms of this gateway",
      unit: "{room}",
    }),
    /** Messages the API and workers send to the gateways, by `kind` (invalidate, leave, disconnect). */
    messages: meter.createCounter("questaria.realtime.messages", {
      description: "Realtime messages sent to the gateways (invalidate after coalescing)",
      unit: "{message}",
    }),
    /** Messages that couldn't be handed to Redis. */
    dropped: meter.createCounter("questaria.realtime.messages.dropped", {
      description: "Realtime messages Redis refused",
      unit: "{message}",
    }),
  },
  events: {
    /** Outbox rows handed to the queue (relayed) or expanded into handler rows, by `step`. */
    relayed: meter.createCounter("questaria.events.relayed", {
      description: "Outbox rows expanded or relayed to the event queue",
      unit: "{row}",
    }),
    /** Durable handler runs, by `handler` and `outcome` (completed, retried, failed). */
    runs: meter.createCounter("questaria.events.runs", {
      description: "Durable event handler runs",
      unit: "{run}",
    }),
    /** Handler run time, by `handler` and `outcome` (completed, failed). */
    duration: meter.createHistogram("questaria.events.duration", {
      description: "Durable event handler run time",
      unit: "ms",
    }),
    /** Jobs of the event queue by `state` (waiting, active, delayed, failed), observed at export. */
    queue: meter.createObservableGauge("questaria.events.queue", {
      description: "Jobs in the event queue",
      unit: "{job}",
    }),
    /** Open outbox rows (not completed or given up), observed at export. */
    backlog: meter.createObservableGauge("questaria.events.backlog", {
      description: "Open rows of the event outbox",
      unit: "{row}",
    }),
  },
} as const;

/**
 * Observes gauges at export time (once a minute by default). The callback may query Redis or the
 * database; a failure leaves the values out of that export with a warning (the next export
 * reads again). Returns the function that stops observing (shutdown).
 */
export function observeGauges(
  gauges: Observable[],
  read: (record: (gauge: Observable, value: number, attributes?: Attributes) => void) => Promise<void> | void,
): () => void {
  const callback: BatchObservableCallback = async (result) => {
    try {
      await read((gauge, value, attributes) => result.observe(gauge, value, attributes));
    } catch (error) {
      // Fallback: the metric is left out of this export; the next export reads again.
      warnFallback(error, "Could not read metrics for the export");
    }
  };

  meter.addBatchObservableCallback(callback, gauges);
  return () => meter.removeBatchObservableCallback(callback, gauges);
}
