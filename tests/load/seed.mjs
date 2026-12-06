/**
 * Seeds the local stack for the load tests through the API: per campaign one game master and
 * `members` players (synthetic accounts, created on their first request), invited by tag and
 * accepted, plus one note every member reads. Writes `tests/load/.seed.json` (gitignored). Running
 * it again reuses campaigns and memberships that exist.
 *
 *   LOAD_TEST_IDENTITY_SECRET=… node tests/load/seed.mjs --campaigns 100 --members 5
 */
import { writeFileSync } from "node:fs";

import { assertLocal, call, inParallel, numberArgs, SEED_FILE } from "./common.mjs";

assertLocal();
const { campaigns: count, members, concurrency } = numberArgs({ campaigns: 10, members: 5, concurrency: 20 });
const started = Date.now();

const { data: rulesets } = await call(1, "GET", "/ruleset?status=ACTIVE");
const rulesetId = rulesets.data[0]?.id;
if (!rulesetId) throw new Error("No active ruleset; run npm run db:seed first");

const campaigns = await inParallel(
  Array.from({ length: count }, (_, index) => index),
  concurrency,
  async (index) => {
    const gm = index * (members + 1) + 1;
    const players = Array.from({ length: members }, (_, offset) => gm + 1 + offset);

    const { data: own } = await call(gm, "GET", "/campaigns");
    let campaign = own.data.find((item) => item.isOwner);
    if (!campaign) {
      ({ data: campaign } = await call(gm, "POST", "/campaigns", { name: `Lasttest ${index + 1}`, rulesetId }));
    }

    for (const player of players) {
      const { data: me } = await call(player, "GET", "/me");
      // 409: a member already, or invited by an earlier run (then accepted below).
      await call(gm, "POST", `/campaigns/${campaign.id}/invitations`, { userTag: me.userTag, role: "PLAYER" }, [409]);
      const { data: open } = await call(player, "GET", "/me/invitations");
      const invitation = open.data.find((item) => item.campaignId === campaign.id);
      if (invitation) await call(player, "POST", `/me/invitations/${invitation.invitationId}/accept`);
    }

    const { data: notes } = await call(gm, "GET", `/campaigns/${campaign.id}/notes`);
    let note = notes.data[0];
    if (!note) {
      ({ data: note } = await call(gm, "POST", `/campaigns/${campaign.id}/notes`, { name: "Lasttest-Notiz", content: "Für alle.", visibility: "ALL" }));
    }

    return { id: campaign.id, gm, players, noteId: note.id };
  },
);

writeFileSync(SEED_FILE, `${JSON.stringify({ campaigns }, null, 2)}\n`);
process.stdout.write(`Seeded ${campaigns.length} campaigns with ${members} players each in ${((Date.now() - started) / 1000).toFixed(1)} s → ${SEED_FILE}\n`);
