import { describe, expect, it } from "vitest";

import type { FullSpell } from "@/modules/spells/api";
import { blankChoice, blankEffect, blankTrack, checkParts, partsOf, partValuesOf } from "@/modules/spells/spellParts";

type Effect = FullSpell["effects"][number];
const base = { targetKey: null, resolution: "AUTOMATIC", saveAbility: null, onSave: null, dependsOnEffectKeys: [], condition: null } as const;
const effect = (key: string, payload: unknown, extra: Partial<Effect> = {}, displayOrder = 0) =>
  ({ ...base, key, payload, displayOrder, ...extra }) as unknown as Effect;
const parts = (effects: Effect[], scalingTracks: FullSpell["scalingTracks"] = []) => partsOf({ effects, choices: [], scalingTracks });

describe("spell parts", () => {
  it("reads damage growing per slot level, healing with the modifier and dice of a track, and sends them back", () => {
    const fireball = effect(
      "fire",
      {
        type: "DAMAGE",
        damageType: "FIRE",
        dice: { count: { type: "ADD", args: [{ type: "CONST", value: 8 }, { type: "MULTIPLY", args: [{ type: "VAR", key: "slot.above" }, { type: "CONST", value: 1 }] }] }, faces: 6 },
      },
      { resolution: "SAVING_THROW", saveAbility: "dex", onSave: "HALF", targetKey: "area" },
    );
    const heal = effect("heal", { type: "HEAL", dice: { count: { type: "CONST", value: 2 }, faces: 8 }, amount: { type: "VAR", key: "caster.modifier" } }, {}, 1);
    const bolt = effect("bolt", { type: "DAMAGE", damageType: "FIRE", dice: { ref: "scale.dice" } }, { resolution: "RANGED_SPELL_ATTACK" }, 2);
    const tracks = [{ key: "dice", scaleBy: "CHARACTER_LEVEL", valueType: "DIE", values: [{ minimumLevel: 1, value: { count: 1, faces: 10 } }] }] as FullSpell["scalingTracks"];

    const form = parts([fireball, heal, bolt], tracks);

    expect(form.effects.map((row) => [row.type, row.diceCount, row.diceFaces, row.perSlot, row.addModifier, row.diceSource, row.kept])).toEqual([
      ["DAMAGE", "8", "6", "1", false, "FIXED", null],
      ["HEAL", "2", "8", "", true, "FIXED", null],
      ["DAMAGE", "", "", "", false, "TRACK", null],
    ]);
    const values = partValuesOf(form, 3);
    expect(values.effects).toEqual([fireball, heal, bolt]);
    expect(values.scalingTracks).toEqual(tracks);
  });

  it("keeps effects the templates can't show and drops slot growth of cantrips", () => {
    const conditional = effect("kept", { type: "INFORMATION", message: "x" }, { condition: { type: "HAS_TAG", tag: "undead" } as never });
    const form = parts([conditional]);
    expect(form.effects[0]!.kept).toBe(conditional);

    const damage = { ...blankEffect("damage"), diceCount: "1", diceFaces: "10", perSlot: "1" };
    expect(partValuesOf({ ...form, effects: [damage] }, 0).effects[0]!.payload).toEqual({
      type: "DAMAGE",
      damageType: "FIRE",
      dice: { count: { type: "CONST", value: 1 }, faces: 10 },
    });
  });

  it("names a kept effect depending on an effect that is gone", () => {
    const kept = effect("kept", { type: "INFORMATION", message: "x" }, { condition: { type: "HAS_TAG", tag: "undead" } as never, dependsOnEffectKeys: ["gone"] });
    const form = parts([kept]);
    expect(checkParts(form, 1, new Set()).get("effects.0.dependsOn")?.key).toBe("effectMissing");
  });

  it("checks effects, choices and tracks like the API", () => {
    const issues = checkParts(
      {
        effects: [
          { ...blankEffect("a"), diceCount: "", diceFaces: "", targetKey: "gone", dependsOn: ["b"] },
          { ...blankEffect("b", "HEAL"), diceSource: "TRACK", diceTrack: "missing", dependsOn: ["a"] },
        ],
        choices: [{ ...blankChoice([]), minimumSelections: "2" }],
        scalingTracks: [{ ...blankTrack([], 0), key: "Bad", scaleBy: "SLOT_LEVEL", steps: [] }],
      },
      0,
      new Set(),
    );

    expect(Object.fromEntries([...issues].map(([path, issue]) => [path, issue.key]))).toEqual({
      "effects.0.dependsOn": "cycle",
      "effects.0.targetKey": "targetMissing",
      "effects.0.diceCount": "rollNeeded",
      "effects.1.dependsOn": "cycle",
      "effects.1.diceTrack": "trackMissing",
      "choices.0.label": "required",
      "choices.0.minimumSelections": "minAboveMax",
      "choices.0.options": "optionsNeeded",
      "scalingTracks.0.key": "trackKey",
      "scalingTracks.0.scaleBy": "cantripSlot",
      "scalingTracks.0.steps": "stepsNeeded",
    });
  });
});
