import {
  createPresencePort,
  createPresenceRecorder,
  isOnline,
  PRESENCE_KEY,
  PRESENCE_ONLINE_MS,
} from "#core/realtime/presence";
import type { Redis } from "#core/redis/client";
import { closeTestRedis, createTestRedis, createUnreachableRedis } from "#test/helpers/testRedis";

describe("realtime presence", () => {
  let redis: Redis;

  beforeAll(async () => {
    redis = await createTestRedis("presence");
  });

  afterAll(async () => {
    await closeTestRedis(redis);
  });

  beforeEach(async () => {
    await redis.del(PRESENCE_KEY);
  });

  it("marks accounts as seen and reads the marks of those that have one", async () => {
    const before = Date.now();
    await createPresenceRecorder(redis).seen(["a", "b", "a"]);

    const seen = await createPresencePort(redis).lastSeen(["a", "b", "c"]);

    expect([...seen.keys()].sort()).toEqual(["a", "b"]);
    expect(seen.get("a")!.getTime()).toBeGreaterThanOrEqual(before);
    expect(isOnline(seen.get("a"))).toBe(true);
    expect(isOnline(seen.get("c"))).toBe(false);
    expect(await redis.pttl(PRESENCE_KEY)).toBeGreaterThan(0);
  });

  it("counts a mark older than the online window as offline and drops month-old marks", async () => {
    const now = Date.now();
    await redis.zadd(PRESENCE_KEY, now - PRESENCE_ONLINE_MS - 1, "away", now - 31 * 24 * 60 * 60 * 1000, "gone");
    await createPresenceRecorder(redis).seen(["here"]);

    const seen = await createPresencePort(redis).lastSeen(["away", "gone", "here"]);

    expect(isOnline(seen.get("away"))).toBe(false);
    expect(seen.has("gone")).toBe(false);
    expect(isOnline(seen.get("here"))).toBe(true);
    expect(await createPresencePort(redis).online(10)).toEqual(["here"]);
  });

  it("knows nobody without Redis or while it is away", async () => {
    expect((await createPresencePort(undefined).lastSeen(["a"])).size).toBe(0);
    const away = createUnreachableRedis();
    expect((await createPresencePort(away).lastSeen(["a"])).size).toBe(0);
    expect(await createPresencePort(away).online(10)).toEqual([]);
    away.disconnect();
  });
});
