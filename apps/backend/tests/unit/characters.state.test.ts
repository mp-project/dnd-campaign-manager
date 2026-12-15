import { applyStateCommand, EMPTY_CHARACTER_STATE, type StateLimits, stateViewOf } from "#src/modules/characters/domain/CharacterState";
import { type SlotCasting, spellSlotsOf } from "#src/modules/characters/domain/SpellSlots";

const LIMITS: StateLimits = {
  maxHitPoints: 30,
  constitutionModifier: 2,
  hitDice: [
    { die: "d10", count: 3 },
    { die: "d6", count: 2 },
  ],
  resources: [
    { id: "f:rage", featureAssetId: "f", key: "rage", name: "Rage", max: 3, recovery: "LONG_REST" },
    { id: "f:surge", featureAssetId: "f", key: "surge", name: "Surge", max: 1, recovery: "SHORT_REST" },
    { id: "f:luck", featureAssetId: "f", key: "luck", name: "Luck", max: 2, recovery: "MANUAL" },
  ],
  slots: [{ level: 1, max: 2 }],
  pact: { level: 2, max: 2 },
  editionYear: 2014,
  preparation: [
    { classKey: "wizard", mode: "SPELLBOOK", max: 2 },
    { classKey: "bard", mode: "KNOWN", max: null },
  ],
  spells: [
    { spellAssetId: "book-1", origin: "SPELLBOOK", classKey: "wizard" },
    { spellAssetId: "book-2", origin: "SPELLBOOK", classKey: "wizard" },
    { spellAssetId: "book-3", origin: "SPELLBOOK", classKey: "wizard" },
    { spellAssetId: "known", origin: "KNOWN", classKey: "bard" },
    { spellAssetId: "trick", origin: "CANTRIP", classKey: "bard" },
  ],
};

const run = (commands: Parameters<typeof applyStateCommand>[2][], limits = LIMITS) =>
  commands.reduce((state, command) => applyStateCommand(state, limits, command).state, EMPTY_CHARACTER_STATE);

describe("character state", () => {
  it("takes back damage and healing by amounts, on top of what others changed, keeping death saves", () => {
    // 30 max: 8 temp, then 12 damage (8 temp + 4), somebody else 5 more; undo the 12.
    const hit = run([{ action: "SET_TEMP_HIT_POINTS", amount: 8 }, { action: "DAMAGE", amount: 12 }, { action: "DAMAGE", amount: 5 }]);
    const undone = applyStateCommand(hit, LIMITS, { action: "ADJUST_HIT_POINTS", current: 4, temp: 8 }).state;
    expect(stateViewOf(undone, LIMITS).hitPoints).toMatchObject({ current: 25, temp: 8 });

    // Dying with a failed save: taking back temp hit points leaves the saves alone.
    const dying = run([{ action: "DAMAGE", amount: 30 }, { action: "SET_TEMP_HIT_POINTS", amount: 3 }, { action: "DAMAGE", amount: 3 }, { action: "DAMAGE", amount: 1 }]);
    const back = applyStateCommand(dying, LIMITS, { action: "ADJUST_HIT_POINTS", current: 0, temp: 3 }).state;
    expect(back.deathSaves).toEqual(dying.deathSaves);
    expect(back.deathSaves.failures).toBe(1);

    // Back above 0 like healing; a dead character isn't brought back.
    expect(applyStateCommand(dying, LIMITS, { action: "ADJUST_HIT_POINTS", current: 2, temp: 0 }).state.deathSaves.failures).toBe(0);
    const dead = run([{ action: "DAMAGE", amount: 60 }]);
    expect(() => applyStateCommand(dead, LIMITS, { action: "ADJUST_HIT_POINTS", current: 5, temp: 0 })).toThrow();
  });

  it("refills resources by their recovery", () => {
    const used = run([
      { action: "USE_RESOURCE", resourceId: "f:rage", amount: 2 },
      { action: "USE_RESOURCE", resourceId: "f:surge", amount: 1 },
      { action: "USE_RESOURCE", resourceId: "f:luck", amount: 5 },
      { action: "USE_SPELL_SLOT", slot: "PACT", amount: 1 },
      { action: "USE_SPELL_SLOT", slot: "1", amount: 1 },
    ]);
    expect(used.resourcesSpent).toEqual({ "f:rage": 2, "f:surge": 1, "f:luck": 2 });

    const short = applyStateCommand(used, LIMITS, { action: "SHORT_REST", hitDice: [] }).state;
    expect(short.resourcesSpent).toEqual({ "f:rage": 2, "f:luck": 2 });
    expect(short.slotsSpent).toEqual({ 1: 1 });

    const long = applyStateCommand(short, LIMITS, { action: "LONG_REST" }).state;
    expect(long.resourcesSpent).toEqual({ "f:luck": 2 });
    expect(long.slotsSpent).toEqual({});
  });

  it("gives back half the hit dice on a 2014 long rest, larger ones first", () => {
    const spent = run([
      { action: "USE_HIT_DIE", die: "d10", amount: 3 },
      { action: "USE_HIT_DIE", die: "d6", amount: 2 },
    ]);
    const rested = applyStateCommand(spent, LIMITS, { action: "LONG_REST" }).state;
    expect(rested.hitDiceSpent).toEqual({ d10: 1, d6: 2 });
    expect(applyStateCommand(spent, { ...LIMITS, editionYear: 2024 }, { action: "LONG_REST" }).state.hitDiceSpent).toEqual({});
  });

  it("shows the state against the sheet's maxima", () => {
    const view = stateViewOf(run([{ action: "DAMAGE", amount: 40 }]), LIMITS);
    expect(view.hitPoints.current).toBe(0);
    expect(view.deathSaves).toMatchObject({ dying: true, dead: false });
    expect(stateViewOf(run([{ action: "DAMAGE", amount: 60 }]), LIMITS).deathSaves.dead).toBe(true);
    // A smaller maximum (a lower level) never shows negative hit points.
    expect(stateViewOf(run([{ action: "DAMAGE", amount: 20 }]), { ...LIMITS, maxHitPoints: 10 }).hitPoints.current).toBe(0);
  });

  it("stabilizes after three successes and refuses saves of the stable", () => {
    const stable = run([
      { action: "DAMAGE", amount: 30 },
      { action: "DEATH_SAVE", result: "SUCCESS" },
      { action: "DEATH_SAVE", result: "SUCCESS" },
      { action: "DEATH_SAVE", result: "SUCCESS" },
    ]);
    expect(stable.deathSaves.stable).toBe(true);
    expect(() => applyStateCommand(stable, LIMITS, { action: "DEATH_SAVE", result: "FAILURE" })).toThrow();
  });

  it("forgets earlier failures once stable, so the next hit is one failure, not death", () => {
    const stable = run([
      { action: "DAMAGE", amount: 30 },
      { action: "DEATH_SAVE", result: "FAILURE" },
      { action: "DEATH_SAVE", result: "FAILURE" },
      { action: "DEATH_SAVE", result: "SUCCESS" },
      { action: "DEATH_SAVE", result: "SUCCESS" },
      { action: "DEATH_SAVE", result: "SUCCESS" },
    ]);
    expect(stable.deathSaves).toEqual({ successes: 0, failures: 0, stable: true });
    const hit = applyStateCommand(stable, LIMITS, { action: "DAMAGE", amount: 1 }).state;
    expect(hit.deathSaves).toEqual({ successes: 0, failures: 1, stable: false });
  });

  it("leaves a character without hit points yet alive when it takes damage", () => {
    const limits = { ...LIMITS, maxHitPoints: 0 };
    const hit = applyStateCommand(EMPTY_CHARACTER_STATE, limits, { action: "DAMAGE", amount: 5 }).state;
    expect(hit.deathSaves.failures).toBe(0);
  });
});

const casting = (overrides: Partial<SlotCasting>): SlotCasting => ({
  castingType: "FULL",
  classLevel: 1,
  unlockLevel: 1,
  multiclassNumerator: 1,
  multiclassDenominator: 1,
  multiclassRounding: "DOWN",
  levels: [],
  ...overrides,
});

describe("spell slots", () => {
  const progression = [
    { casterLevel: 4, slotLevel: 1, slotCount: 4 },
    { casterLevel: 4, slotLevel: 2, slotCount: 3 },
  ];

  it("takes the class's own table for one caster", () => {
    const wizard = casting({ classLevel: 2, levels: [{ level: 1, spellSlots: [2], pactSlots: null, pactSlotLevel: null }, { level: 2, spellSlots: [3], pactSlots: null, pactSlotLevel: null }] });
    expect(spellSlotsOf([wizard], progression)).toEqual({ slots: [{ level: 1, max: 3 }], pact: null });
  });

  it("adds multiclass shares up to a caster level and keeps pact magic apart", () => {
    const wizard = casting({ classLevel: 3 });
    const paladin = casting({ castingType: "HALF", classLevel: 3, multiclassDenominator: 2, multiclassRounding: "DOWN", unlockLevel: 2 });
    const warlock = casting({
      castingType: "PACT",
      classLevel: 2,
      multiclassNumerator: null,
      multiclassDenominator: null,
      multiclassRounding: null,
      levels: [{ level: 2, spellSlots: [], pactSlots: 2, pactSlotLevel: 1 }],
    });
    expect(spellSlotsOf([wizard, paladin, warlock], progression)).toEqual({
      slots: [
        { level: 1, max: 4 },
        { level: 2, max: 3 },
      ],
      pact: { level: 1, max: 2 },
    });
  });

  it("counts no casting below its unlock level", () => {
    expect(spellSlotsOf([casting({ castingType: "HALF", classLevel: 1, unlockLevel: 2 })], progression)).toEqual({ slots: [], pact: null });
  });

  describe("spells", () => {
    const spell = (spellAssetId: string, level: number, extra: Partial<{ concentration: boolean; ritual: boolean }> = {}) => ({
      spellAssetId,
      level,
      concentration: extra.concentration ?? false,
      ritual: extra.ritual ?? false,
    });
    const reasonOf = (work: () => unknown) => {
      try {
        work();
      } catch (error) {
        return (error as { details?: { reason?: string } }).details?.reason;
      }
      return null;
    };

    it("prepares spellbook spells within the number and refuses known casters", () => {
      let state = EMPTY_CHARACTER_STATE;
      state = applyStateCommand(state, LIMITS, { action: "PREPARE_SPELL", classKey: "wizard", spell: spell("book-1", 1), prepared: true }).state;
      state = applyStateCommand(state, LIMITS, { action: "PREPARE_SPELL", classKey: "wizard", spell: spell("book-2", 1), prepared: true }).state;
      expect(state.preparedSpells.wizard).toEqual(["book-1", "book-2"]);
      expect(
        reasonOf(() => applyStateCommand(state, LIMITS, { action: "PREPARE_SPELL", classKey: "wizard", spell: spell("book-3", 1), prepared: true })),
      ).toBe("preparedLimit");
      expect(
        reasonOf(() => applyStateCommand(EMPTY_CHARACTER_STATE, LIMITS, { action: "PREPARE_SPELL", classKey: "wizard", spell: spell("other", 1), prepared: true })),
      ).toBe("notInSpellbook");
      expect(
        reasonOf(() => applyStateCommand(EMPTY_CHARACTER_STATE, LIMITS, { action: "PREPARE_SPELL", classKey: "bard", spell: spell("known", 1), prepared: true })),
      ).toBe("notPreparing");
      state = applyStateCommand(state, LIMITS, { action: "PREPARE_SPELL", classKey: "wizard", spell: spell("book-1", 1), prepared: false }).state;
      expect(stateViewOf(state, LIMITS).preparedSpells).toEqual([{ classKey: "wizard", spellAssetId: "book-2" }]);
    });

    it("lets prepared spells that left the spellbook count for nothing", () => {
      const state = { ...EMPTY_CHARACTER_STATE, preparedSpells: { wizard: ["gone", "book-1"] } };
      // "gone" is no longer in the book: neither ready nor against the limit, dropped on the next change.
      expect(reasonOf(() => applyStateCommand(state, LIMITS, { action: "CAST_SPELL", spell: spell("gone", 1), slot: "1" }))).toBe("notCastable");
      const next = applyStateCommand(state, LIMITS, { action: "PREPARE_SPELL", classKey: "wizard", spell: spell("book-2", 1), prepared: true }).state;
      expect(next.preparedSpells.wizard).toEqual(["book-1", "book-2"]);
    });

    it("casts with a slot of the spell's level or higher and keeps one concentration", () => {
      let state = applyStateCommand(EMPTY_CHARACTER_STATE, LIMITS, { action: "CAST_SPELL", spell: spell("known", 1, { concentration: true }), slot: "1" }).state;
      expect(state.slotsSpent).toEqual({ "1": 1 });
      expect(state.concentration).toEqual({ spellAssetId: "known", level: 1 });
      state = applyStateCommand(state, LIMITS, { action: "CAST_SPELL", spell: spell("trick", 0), slot: null }).state;
      expect(state.concentration?.spellAssetId).toBe("known");
      expect(reasonOf(() => applyStateCommand(state, LIMITS, { action: "CAST_SPELL", spell: spell("known", 2), slot: "1" }))).toBe("slotTooLow");
      expect(reasonOf(() => applyStateCommand(state, LIMITS, { action: "CAST_SPELL", spell: spell("known", 1), slot: null }))).toBe("slotNeeded");
      expect(reasonOf(() => applyStateCommand(state, LIMITS, { action: "CAST_SPELL", spell: spell("book-1", 1), slot: "1" }))).toBe("notCastable");
      // A spellbook ritual is cast from the book without preparing and without a slot.
      expect(applyStateCommand(state, LIMITS, { action: "CAST_SPELL", spell: spell("book-1", 1, { ritual: true }), slot: null }).state.slotsSpent).toEqual({ "1": 1 });
      state = applyStateCommand(state, LIMITS, { action: "CAST_SPELL", spell: spell("known", 1), slot: "PACT" }).state;
      expect(state.slotsSpent.PACT).toBe(1);
      // Falling to 0 hit points ends concentration.
      expect(applyStateCommand(state, LIMITS, { action: "DAMAGE", amount: 30 }).state.concentration).toBeNull();
      expect(applyStateCommand(state, LIMITS, { action: "END_CONCENTRATION" }).state.concentration).toBeNull();
    });
  });

  it("spends no hit dice of a dead character and brings a natural 20 back to at most the maximum", () => {
    const dead = { ...EMPTY_CHARACTER_STATE, hitPointLoss: 30, deathSaves: { successes: 0, failures: 3, stable: false } };
    expect(() => applyStateCommand(dead, LIMITS, { action: "SHORT_REST", hitDice: [{ die: "d10", rolls: [5] }] })).toThrow();

    const empty = { ...LIMITS, maxHitPoints: 0 };
    const back = applyStateCommand(EMPTY_CHARACTER_STATE, empty, { action: "DEATH_SAVE", result: "CRITICAL_SUCCESS" });
    expect(stateViewOf(back.state, empty).hitPoints.current).toBe(0);
  });

  it("keeps coins per currency, refusing to go below zero", () => {
    const purse = run([
      { action: "COINS", changes: { GP: 10, SP: 4 } },
      { action: "COINS", changes: { GP: -10, CP: 7 } },
    ]);
    expect(stateViewOf(purse, LIMITS).coins).toEqual({ CP: 7, SP: 4, EP: 0, GP: 0, PP: 0 });
    // A currency spent to nothing leaves the stored purse.
    expect(purse.coins).toEqual({ SP: 4, CP: 7 });
    expect(() => applyStateCommand(purse, LIMITS, { action: "COINS", changes: { SP: -5 } })).toThrow(expect.objectContaining({ details: expect.objectContaining({ reason: "notEnoughCoins" }) }));
  });
});
