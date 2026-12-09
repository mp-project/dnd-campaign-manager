import { randomUUID } from "node:crypto";

import { toShortId as contractsShortId } from "@dnd/contracts/shortId";

import { toShortId } from "#core/text/shortId";

describe("short ids", () => {
  it("match the contracts package", () => {
    const ids = ["00000000-0000-0000-0000-000000000000", "ffffffff-ffff-ffff-ffff-ffffffffffff", ...Array.from({ length: 50 }, () => randomUUID())];

    for (const id of ids) {
      expect(toShortId(id)).toBe(contractsShortId(id));
    }
  });
});
