import { afterEach, describe, expect, it } from "vitest";

import { focusFirstInvalid } from "@/core/ui/focusInvalid";

describe("focusFirstInvalid", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("focuses the first invalid field inside the form", async () => {
    document.body.innerHTML = `
      <input id="outside" aria-invalid="true">
      <form><input id="ok"><input id="first" aria-invalid="true"><input id="second" aria-invalid="true"></form>`;

    expect(await focusFirstInvalid(document.querySelector("form"))).toBe(true);
    expect(document.activeElement?.id).toBe("first");
  });

  it("leaves focus alone when nothing is invalid", async () => {
    document.body.innerHTML = `<form><input id="ok"></form>`;

    expect(await focusFirstInvalid(document.querySelector("form"))).toBe(false);
    expect(document.activeElement).toBe(document.body);
  });
});
