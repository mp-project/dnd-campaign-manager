/**
 * REST load of the local stack with k6: every virtual user is one seeded account and does what a
 * player or game master does on a campaign page (profile, campaign, notes, compendium); game
 * masters also save their campaign's note now and then. Reads the accounts from `.seed.json`.
 *
 *   LOAD_TEST_IDENTITY_SECRET=… npm run load:rest -- -e VUS=200 -e DURATION=2m
 *   Without k6 installed, its Docker image (on macOS `host.docker.internal` reaches the local API):
 *   docker run --rm -i -v "$PWD/tests/load:/load" -e LOAD_TEST_IDENTITY_SECRET \
 *     -e LOAD_API=http://host.docker.internal:5301/api/v1 grafana/k6 run -e VUS=200 /load/rest.k6.js
 */
/* global __ENV, __VU, open */
import { check, sleep } from "k6";
import http from "k6/http";

const API = __ENV.LOAD_API || "http://api.localhost:5301/api/v1";
const SECRET = __ENV.LOAD_TEST_IDENTITY_SECRET;
const seed = JSON.parse(open("./.seed.json"));
const accounts = seed.campaigns.flatMap((campaign) => [
  { n: campaign.gm, campaign, gm: true },
  ...campaign.players.map((n) => ({ n, campaign, gm: false })),
]);

export const options = {
  scenarios: {
    pages: {
      executor: "constant-vus",
      vus: Math.min(Number(__ENV.VUS || 50), accounts.length),
      duration: __ENV.DURATION || "1m",
    },
  },
  thresholds: {
    http_req_failed: ["rate<0.01"],
    "http_req_duration{kind:read}": ["p(95)<300"],
    "http_req_duration{kind:write}": ["p(95)<800"],
    // Listed per request so the summary shows each one's times (generous bounds, only reported).
    ...Object.fromEntries(["me", "campaign", "notes", "classes", "note", "note-update"].map((name) => [`http_req_duration{name:${name}}`, ["p(95)<5000"]])),
  },
};

export function setup() {
  if (!SECRET) throw new Error("Set LOAD_TEST_IDENTITY_SECRET");
  // host.docker.internal: k6 from its Docker image reaching this machine's local API.
  if (!/^https?:\/\/(([a-z0-9-]+\.)*localhost|127\.0\.0\.1|host\.docker\.internal)(:\d+)?\//.test(API)) {
    throw new Error(`Only the local stack, not ${API}`);
  }
}

export default function () {
  const account = accounts[(__VU - 1) % accounts.length];
  const { campaign } = account;
  const read = { headers: { authorization: `Bearer load-test:${SECRET}:${account.n}` }, tags: { kind: "read" } };

  const answers = http.batch([
    ["GET", `${API}/me`, null, { ...read, tags: { kind: "read", name: "me" } }],
    ["GET", `${API}/campaigns/${campaign.id}`, null, { ...read, tags: { kind: "read", name: "campaign" } }],
    ["GET", `${API}/campaigns/${campaign.id}/notes`, null, { ...read, tags: { kind: "read", name: "notes" } }],
    ["GET", `${API}/campaigns/${campaign.id}/catalog/classes`, null, { ...read, tags: { kind: "read", name: "classes" } }],
  ]);
  check(answers, { "reads answer 200": (all) => all.every((answer) => answer.status === 200) });

  if (account.gm && Math.random() < 0.2) {
    const note = http.get(`${API}/campaigns/${campaign.id}/notes/${campaign.noteId}`, { ...read, tags: { kind: "read", name: "note" } });
    if (note.status === 200) {
      const body = note.json();
      const saved = http.patch(
        `${API}/campaigns/${campaign.id}/notes/${campaign.noteId}`,
        JSON.stringify({ content: `Für alle. ${Date.now()}`, expectedVersion: body.version, expectedAssetVersion: body.assetVersion }),
        { headers: { ...read.headers, "content-type": "application/json" }, tags: { kind: "write", name: "note-update" } },
      );
      // Another game master window may have saved first: a 412 is the expected answer then.
      check(saved, { "note saved or conflict": (answer) => answer.status === 200 || answer.status === 412 });
    }
  }

  // A person reads a page for a while before the next one.
  sleep(1 + Math.random() * 2);
}
