/**
 * Work a module wants done regularly, not caused by a request or an event (reminders before a date).
 * Modules register tasks at start; only the worker runs them (`src/workers/mediaWorker.ts`), each in
 * its own loop, every `intervalMs` after the last run ended. The database is the truth: a task finds
 * what is due itself and marks what it did, so a restart or a second worker repeats nothing (it
 * claims under locks) and nothing waits in Redis, which keeps no disk in the cluster.
 */
type ScheduledTask = {
  /** `<module>.<what>`; the log context's `task` while it runs. */
  name: string;
  intervalMs: number;
  /** Does what is due at `now`; throws on failure (the loop reports it and tries again). */
  run(now: Date): Promise<void>;
};

export type ScheduledTasks = {
  register(task: ScheduledTask): void;
  list(): readonly ScheduledTask[];
};

export function createScheduledTasks(): ScheduledTasks {
  const tasks = new Map<string, ScheduledTask>();

  return {
    register: (task) => {
      if (tasks.has(task.name)) {
        throw new Error(`Scheduled task '${task.name}' is already registered`);
      }
      tasks.set(task.name, task);
    },
    list: () => [...tasks.values()],
  };
}
