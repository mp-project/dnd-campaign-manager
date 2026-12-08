import { describe, expect, it } from "vitest";
import { defineComponent, h } from "vue";

import { useSpellFormat } from "@/modules/spells/format";

import { mountWithApp } from "../../helpers/mount";

async function withFormat(): Promise<ReturnType<typeof useSpellFormat>> {
  let format: ReturnType<typeof useSpellFormat> | undefined;
  await mountWithApp(
    defineComponent({
      setup() {
        format = useSpellFormat();
        return () => h("div");
      },
    }),
  );
  return format!;
}

const spell = {
  level: 0,
  castingTimeType: "MINUTE" as const,
  castingTimeAmount: 10,
  rangeType: "TOUCH" as const,
  rangeDistance: null,
  rangeUnit: null,
  durationType: "TIMED" as const,
  durationAmount: 1,
  durationUnit: "HOUR" as const,
  requiresConcentration: true,
  componentVerbal: true,
  componentSomatic: false,
  componentMaterial: false,
};

describe("spell format", () => {
  it("names level, casting time, range, duration and components as the rules do", async () => {
    const format = await withFormat();

    expect(format.level(0)).toBe("Zaubertrick");
    expect(format.level(4)).toBe("Grad 4");
    expect(format.castingTime(spell)).toBe("10 Minuten");
    expect(format.range(spell)).toBe("Berührung");
    expect(format.duration(spell)).toBe("1 Stunde");
    expect(format.fullDuration(spell)).toBe("Konzentration, bis zu 1 Stunde");
    expect(format.components(spell)).toBe("V");
  });
});
