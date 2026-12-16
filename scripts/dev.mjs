/**
 * `npm run dev`: starts the app's local services and stops all of them together.
 *
 * Every service runs in a process group of its own, so Ctrl+C in the terminal reaches only this
 * runner, not each process separately (which delivered the signal two or three times and made
 * `tsx watch` kill its process at once or wait for one that was already gone). On Ctrl+C, SIGTERM
 * or a service that ends by itself, the runner sends SIGTERM once to each service, waits until
 * they are done (the backend processes end within 3 s, `tsx watch` gives them 5 s), then kills
 * whatever is left of their process groups. A second Ctrl+C kills everything at once.
 *
 * The compose services (database, Redis, storage, mail) keep running; `npm run docker:down` or
 * `npm run compose -- stop` stops them.
 */
import { spawn } from "node:child_process";

const SERVICES = [
  { name: "api", command: ["npm", "run", "-s", "dev", "--workspace", "@dnd/backend"] },
  { name: "media-worker", command: ["npm", "run", "-s", "media:worker:dev", "--workspace", "@dnd/backend"] },
  { name: "realtime", command: ["npm", "run", "-s", "realtime:dev", "--workspace", "@dnd/backend"] },
  { name: "frontend", command: ["npm", "run", "-s", "dev", "--workspace", "@dnd/frontend"] },
  { name: "demo", command: ["node", "scripts/dev-demo.mjs"] },
  { name: "admin", command: ["node", "scripts/dev-admin.mjs"] },
];

/** Longer than `tsx watch` waits for its process (5 s), so it can still end it the normal way. */
const STOP_TIMEOUT_MS = 8000;

/** One Ctrl+C can arrive twice (terminal and npm); only a later one means "kill now". */
const REPEATED_SIGNAL_MS = 1000;

/** Process groups need POSIX; elsewhere the runner signals the service's process only. */
const groups = process.platform !== "win32";

const running = new Map();
let stopping;
let firstSignalAt = 0;
let exitCode = 0;

function log(message) {
  console.log(`[dev] ${message}`);
}

function signalService(child, signal, wholeGroup) {
  try {
    if (groups && wholeGroup) {
      process.kill(-child.pid, signal);
    } else {
      child.kill(signal);
    }
  } catch (error) {
    // Already gone; there is nothing left to stop.
    if (error.code !== "ESRCH") throw error;
  }
}

function killAll() {
  for (const [, child] of running) signalService(child, "SIGKILL", true);
}

async function stopAll(reason) {
  stopping ??= (async () => {
    log(`stopping (${reason}) …`);

    const left = [...running.values()].filter((child) => child.exitCode === null && child.signalCode === null);
    // Only the service's own process: npm passes it on once to tsx, tsx once to the app.
    for (const child of left) signalService(child, "SIGTERM", false);

    const exited = Promise.all(left.map((child) => new Promise((resolve) => child.once("exit", resolve))));
    const timedOut = await Promise.race([
      exited.then(() => false),
      new Promise((resolve) => setTimeout(() => resolve(true), STOP_TIMEOUT_MS).unref()),
    ]);

    if (timedOut) {
      const names = [...running].filter(([, c]) => c.exitCode === null && c.signalCode === null).map(([n]) => n);
      log(`not stopped after ${STOP_TIMEOUT_MS / 1000} s, killing: ${names.join(", ")}`);
      exitCode ||= 1;
    }

    // Also whatever a service left behind in its group (a hanging watcher, a child of a child).
    killAll();
    log("stopped");
    process.exit(exitCode);
  })();

  return stopping;
}

function onSignal(signal) {
  const now = Date.now();

  if (!stopping) {
    firstSignalAt = now;
    void stopAll(signal);
    return;
  }

  if (now - firstSignalAt >= REPEATED_SIGNAL_MS) {
    log("killing everything now");
    killAll();
    process.exit(130);
  }
}

for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(signal, () => onSignal(signal));

for (const { name, command } of SERVICES) {
  const [file, ...args] = command;
  const child = spawn(file, args, {
    // The services read nothing from the terminal; a background group that did would be stopped.
    stdio: ["ignore", "inherit", "inherit"],
    detached: groups,
    shell: process.platform === "win32",
  });

  running.set(name, child);
  child.on("error", (error) => {
    log(`${name} could not start: ${error.message}`);
    exitCode ||= 1;
    void stopAll(`${name} failed`);
  });
  child.on("exit", (code, signal) => {
    if (stopping) return;
    log(`${name} ended (${signal ?? `exit code ${code}`}), stopping the others`);
    exitCode = code || 1;
    void stopAll(`${name} ended`);
  });
}

// If the runner itself dies, the detached groups would live on; take them along.
process.on("exit", () => killAll());
