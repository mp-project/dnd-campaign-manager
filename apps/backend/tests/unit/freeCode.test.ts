import { nextFreeCode } from "#core/content/freeCode";

describe("nextFreeCode", () => {
  it("keeps a free code and numbers a taken one, within the length", () => {
    expect(nextFreeCode("sage", [], 100)).toBe("sage");
    expect(nextFreeCode("sage", ["sage", "sage-2"], 100)).toBe("sage-3");
    expect(nextFreeCode("abcd-ef", ["abcd-ef"], 7)).toBe("abcd-2");
  });
});
