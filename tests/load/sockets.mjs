/**
 * Socket load of the local realtime gateway: opens `sockets` connections of the seeded accounts
 * (more sockets than accounts means several tabs per account), each joins its campaign; meanwhile
 * every campaign's game master saves the campaign's note `writes` times a minute through the API.
 * Measures connecting, joining and the time from a save until each member's socket hears about it
 * (the `invalidate` of `notes`), and how many of those messages never arrived.
 *
 *   LOAD_TEST_IDENTITY_SECRET=… node tests/load/sockets.mjs --sockets 2000 --ramp 60 --duration 120
 *
 * The machine's open-file limit must allow the sockets of this process and of the gateway
 * (`ulimit -n`; macOS defaults to 256).
 */
import { io } from "socket.io-client";

import { assertLocal, call, numberArgs, percentile, readSeed, REALTIME, tokenOf } from "./common.mjs";

assertLocal();
const options = numberArgs({ sockets: 0, ramp: 30, duration: 60, writes: 6 });
const { campaigns } = readSeed();
const accounts = campaigns.flatMap((campaign) => [campaign.gm, ...campaign.players].map((n) => ({ n, campaign })));
const total = options.sockets || accounts.length;

const stats = {
  connectMs: [],
  refused: {},
  joinMs: [],
  joinRefused: {},
  deliveryMs: [],
  disconnects: 0,
  writes: 0,
  writeConflicts: 0,
  writeFailures: 0,
};
const sockets = [];
/** The latest save per campaign: its number and when its request went out. */
const latestWrite = new Map();
/** Expected deliveries: for each save, the sockets of its campaign that were in the room. */
let expected = 0;
let received = 0;
const roomMembers = new Map();

function open(account) {
  const started = performance.now();
  const socket = io(REALTIME, {
    path: "/realtime/socket.io",
    transports: ["websocket"],
    auth: { token: tokenOf(account.n) },
    reconnection: false,
  });
  const seen = new Set();

  socket.on("connect", () => {
    stats.connectMs.push(performance.now() - started);
    const joining = performance.now();
    socket.emit("campaign:join", account.campaign.id, (result) => {
      if (result?.ok) {
        stats.joinMs.push(performance.now() - joining);
        roomMembers.set(account.campaign.id, (roomMembers.get(account.campaign.id) ?? 0) + 1);
      } else {
        const reason = result?.reason ?? "unknown";
        stats.joinRefused[reason] = (stats.joinRefused[reason] ?? 0) + 1;
      }
    });
  });
  socket.on("connect_error", (error) => {
    const code = error?.data?.code ?? error?.message ?? "unknown";
    stats.refused[code] = (stats.refused[code] ?? 0) + 1;
  });
  socket.on("disconnect", () => {
    stats.disconnects += 1;
  });
  socket.on("invalidate", (message) => {
    if (message?.resource !== "notes" || message.campaignId !== account.campaign.id) return;
    const write = latestWrite.get(account.campaign.id);
    if (!write || seen.has(write.number)) return;
    seen.add(write.number);
    received += 1;
    stats.deliveryMs.push(performance.now() - write.at);
  });
  sockets.push(socket);
}

/** One save of the campaign's note by its game master. */
async function write(campaign, number) {
  try {
    const { data: note } = await call(campaign.gm, "GET", `/campaigns/${campaign.id}/notes/${campaign.noteId}`);
    expected += roomMembers.get(campaign.id) ?? 0;
    latestWrite.set(campaign.id, { number, at: performance.now() });
    const saved = await call(
      campaign.gm,
      "PATCH",
      `/campaigns/${campaign.id}/notes/${campaign.noteId}`,
      { content: `Für alle. ${number}`, expectedVersion: note.version, expectedAssetVersion: note.assetVersion },
      [412],
    );
    stats.writes += 1;
    if (saved.status === 412) stats.writeConflicts += 1;
  } catch {
    stats.writeFailures += 1;
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Connect over the ramp, evenly spread.
const gap = (options.ramp * 1000) / total;
for (let index = 0; index < total; index += 1) {
  open(accounts[index % accounts.length]);
  if (gap >= 1) await sleep(gap);
}
await sleep(3000);

// Save every campaign's note `writes` times a minute, campaigns spread across the interval.
const interval = 60_000 / options.writes;
let number = 0;
const until = Date.now() + options.duration * 1000;
const writers = campaigns.map(async (campaign, index) => {
  await sleep((interval * index) / campaigns.length);
  while (Date.now() < until) {
    number += 1;
    const started = Date.now();
    await write(campaign, number);
    await sleep(Math.max(0, interval - (Date.now() - started)));
  }
});
await Promise.all(writers);
// Late messages still count.
await sleep(5000);

const sorted = (values) => [...values].sort((a, b) => a - b);
const summary = (values) => {
  const list = sorted(values);
  const round = (value) => (value === null ? null : Math.round(value));
  return { count: list.length, p50: round(percentile(list, 50)), p95: round(percentile(list, 95)), p99: round(percentile(list, 99)), max: round(list.at(-1) ?? null) };
};
const connected = sockets.filter((socket) => socket.connected).length;

process.stdout.write(
  `${JSON.stringify(
    {
      sockets: { opened: total, connected, refused: stats.refused, disconnects: stats.disconnects, connectMs: summary(stats.connectMs) },
      joins: { ms: summary(stats.joinMs), refused: stats.joinRefused },
      writes: { done: stats.writes, conflicts: stats.writeConflicts, failures: stats.writeFailures },
      deliveries: { expected, received, missed: Math.max(0, expected - received), ms: summary(stats.deliveryMs) },
    },
    null,
    2,
  )}\n`,
);

for (const socket of sockets) socket.disconnect();
process.exit(0);
