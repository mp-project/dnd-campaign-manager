import { describe, expect, it } from "vitest";
import { nextTick, ref } from "vue";

import { pruneDerivedFilters } from "@/core/ui/listFilters";

describe("filters with options from the loaded rows", () => {
  it("drop a chosen value once it is no longer offered, and leave other filters alone", async () => {
    const places = ref(["harbour", "market"]);
    const active = ref<Record<string, string[]>>({ location: ["harbour", "market"], role: ["ALLY"] });
    pruneDerivedFilters(
      active,
      () => [
        { key: "role", options: [] },
        ...(places.value.length ? [{ key: "location", options: places.value.map((value) => ({ value })) }] : []),
      ],
      ["location"],
    );

    places.value = ["market"];
    await nextTick();
    expect(active.value).toEqual({ location: ["market"], role: ["ALLY"] });

    // The whole filter goes when no row has a place.
    places.value = [];
    await nextTick();
    expect(active.value).toEqual({ location: [], role: ["ALLY"] });
  });
});
