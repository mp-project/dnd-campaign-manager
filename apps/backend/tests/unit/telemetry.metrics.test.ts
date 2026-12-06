import { metrics } from "@opentelemetry/api";
import {
  AggregationTemporality,
  InMemoryMetricExporter,
  MeterProvider,
  PeriodicExportingMetricReader,
} from "@opentelemetry/sdk-metrics";

/** Values of a metric in the exported batches, by its attributes. */
function valuesOf(exporter: InMemoryMetricExporter, name: string): Array<{ attributes: object; value: unknown }> {
  return exporter
    .getMetrics()
    .flatMap((batch) => batch.scopeMetrics.flatMap((scope) => scope.metrics))
    .filter((metric) => metric.descriptor.name === name)
    .flatMap((metric) => metric.dataPoints.map((point) => ({ attributes: point.attributes, value: point.value })));
}

describe("app metrics", () => {
  let exporter: InMemoryMetricExporter;
  let reader: PeriodicExportingMetricReader;
  let provider: MeterProvider;
  let module: typeof import("#core/telemetry/metrics");

  beforeEach(async () => {
    exporter = new InMemoryMetricExporter(AggregationTemporality.CUMULATIVE);
    reader = new PeriodicExportingMetricReader({ exporter, exportIntervalMillis: 60_000 });
    provider = new MeterProvider({ readers: [reader] });
    metrics.setGlobalMeterProvider(provider);
    // Loaded after the provider, as in the processes (the SDK starts before the app).
    await jest.isolateModulesAsync(async () => {
      module = await import("#core/telemetry/metrics");
    });
  });

  afterEach(async () => {
    await provider.shutdown();
    metrics.disable();
  });

  it("exports counters with their attributes", async () => {
    module.appMetrics.realtime.connections.add(1);
    module.appMetrics.realtime.connections.add(1);
    module.appMetrics.realtime.connections.add(-1);
    module.appMetrics.realtime.joins.add(1, { outcome: "joined" });
    module.appMetrics.realtime.joins.add(1, { outcome: "notFound" });

    await reader.forceFlush();

    expect(valuesOf(exporter, "questaria.realtime.connections")).toEqual([{ attributes: {}, value: 1 }]);
    expect(valuesOf(exporter, "questaria.realtime.joins")).toEqual(
      expect.arrayContaining([
        { attributes: { outcome: "joined" }, value: 1 },
        { attributes: { outcome: "notFound" }, value: 1 },
      ]),
    );
  });

  it("observes gauges at export and stops when asked", async () => {
    let rooms = 3;
    const stop = module.observeGauges([module.appMetrics.realtime.rooms], (record) => {
      record(module.appMetrics.realtime.rooms, rooms);
    });

    await reader.forceFlush();
    expect(valuesOf(exporter, "questaria.realtime.rooms").at(-1)?.value).toBe(3);

    rooms = 5;
    stop();
    exporter.reset();
    await reader.forceFlush();
    // Not read again: the export may repeat the last reading, never the new value.
    expect(valuesOf(exporter, "questaria.realtime.rooms").map((point) => point.value)).not.toContain(5);
  });

  it("leaves a gauge out of the export when reading it fails", async () => {
    module.observeGauges([module.appMetrics.events.backlog], async () => {
      throw new Error("database away");
    });

    await expect(reader.forceFlush()).resolves.toBeUndefined();
    expect(valuesOf(exporter, "questaria.events.backlog")).toEqual([]);
  });
});
