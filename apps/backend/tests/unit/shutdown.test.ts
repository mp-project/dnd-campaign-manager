import { ProcessShutdown, shutdownDeadlineMs } from "#core/runtime/shutdown";
import { captureLogs } from "#test/helpers/logCapture";

function setup(deadlineMs = 300) {
  const logs = captureLogs();
  const exit = jest.fn<void, [number]>();
  const shutdown = new ProcessShutdown({ service: "api", logger: logs.logger, deadlineMs, exit });

  return { logs, exit, shutdown };
}

describe("ProcessShutdown", () => {
  it("runs the steps last registered first, logs the stop and exits with the given code", async () => {
    const { logs, exit, shutdown } = setup();
    const order: string[] = [];
    shutdown.add("database", () => {
      order.push("database");
    });
    shutdown.add("server", async () => {
      order.push("server");
    });

    await shutdown.run("SIGTERM");

    expect(order).toEqual(["server", "database"]);
    expect(exit).toHaveBeenCalledWith(0);
    expect(logs.find("system.processStopped")[0]).toMatchObject({ process: { service: "api", reason: "SIGTERM" } });
  });

  it("runs only once", async () => {
    const { exit, shutdown } = setup();
    const step = jest.fn();
    shutdown.add("server", step);

    await Promise.all([shutdown.run("SIGINT"), shutdown.run("SIGTERM"), shutdown.run("FATAL", 1)]);

    expect(step).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledWith(0);
  });

  it("goes on after a failing step and exits with 1", async () => {
    const { logs, exit, shutdown } = setup();
    const database = jest.fn();
    shutdown.add("database", database);
    shutdown.add("server", () => Promise.reject(new Error("close failed")));

    await shutdown.run("SIGTERM");

    expect(database).toHaveBeenCalled();
    expect(exit).toHaveBeenCalledWith(1);
    expect(logs.lines().some((line) => JSON.stringify(line).includes("Shutdown step failed: server"))).toBe(true);
  });

  it("stops waiting for a hanging step at the deadline and still exits", async () => {
    const { exit, shutdown } = setup(300);
    const database = jest.fn();
    shutdown.add("database", database);
    shutdown.add("sockets", () => new Promise<void>(() => {}));

    const started = Date.now();
    await shutdown.run("SIGINT");

    expect(Date.now() - started).toBeLessThan(600);
    // The hanging step used up the time of the steps; the rest is skipped, the exit is not.
    expect(database).not.toHaveBeenCalled();
    expect(exit).toHaveBeenCalledWith(1);
  });

  it("keeps the exit code of a failed start or a fatal error", async () => {
    const { exit, shutdown } = setup();

    await shutdown.run("STARTUP_FAILURE", 1);

    expect(exit).toHaveBeenCalledWith(1);
  });

  it("stays below what tsx watch (5 s) and Kubernetes (30 s) give a process", () => {
    expect(shutdownDeadlineMs("development")).toBeLessThan(5000);
    expect(shutdownDeadlineMs("production")).toBeLessThan(30_000);
  });
});
