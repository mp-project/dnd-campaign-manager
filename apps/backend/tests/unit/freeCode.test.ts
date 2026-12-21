import { freeCodePrefix, nextFreeCode } from "#core/content/freeCode";

describe("nextFreeCode", () => {
  it("keeps a free code and numbers a taken one, within the length", () => {
    expect(nextFreeCode("sage", [], 100)).toBe("sage");
    expect(nextFreeCode("sage", ["sage", "sage-2"], 100)).toBe("sage-3");
    expect(nextFreeCode("abcd-ef", ["abcd-ef"], 7)).toBe("abcd-2");
  });

  it("reads taken codes by a prefix every shortened copy starts with", () => {
    const base = `${"a".repeat(95)}-x`;
    const prefix = freeCodePrefix(base);
    const taken = [base];

    // The first thousand copies, each taking the next number.
    for (let index = 0; index < 1000; index += 1) taken.push(nextFreeCode(base, taken, 100));

    expect(taken.every((code) => code.startsWith(prefix) && code.length <= 100)).toBe(true);
    expect(new Set(taken).size).toBe(taken.length);
  });
});
