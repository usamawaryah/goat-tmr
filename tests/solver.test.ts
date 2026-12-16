import { describe, expect, it } from "vitest";
import { DEFAULT_FEEDS } from "../src/lib/feeds";
import { computeTargets, defaultAnimal, wandaTargets } from "../src/lib/requirements";
import { checkMix, formulate } from "../src/lib/solver";

const byId = new Map(DEFAULT_FEEDS.map((f) => [f.id, f]));
const sel = (pairs: [string, number][]) => pairs.map(([feedId, price]) => ({ feedId, price }));

describe("requirements", () => {
  it("gives sensible protein and energy for each category", () => {
    for (const c of ["maintenance", "pregnant", "lactating", "kids", "fattening", "buck"] as const) {
      const t = computeTargets(defaultAnimal(c));
      expect(t.cp).toBeGreaterThan(7);
      expect(t.cp).toBeLessThan(19);
      expect(t.me).toBeGreaterThan(1.8);
      expect(t.me).toBeLessThan(2.9);
    }
  });
});

describe("formulate", () => {
  it("makes a feasible least-cost fattening TMR from common feeds", () => {
    const t = computeTargets(defaultAnimal("fattening"));
    const r = formulate(
      byId,
      sel([
        ["wheat-straw", 25],
        ["berseem-full-bloom", 8],
        ["maize-yellow", 85],
        ["cotton-seed-cake-undec", 95],
        ["canola-meal-rapseed-meal", 110],
        ["wheat-bran", 70],
        ["molasses", 45],
        ["calcium-carbonate", 30],
        ["dcp", 200],
        ["mineral-mix", 250],
      ]),
      t,
    );
    expect(r.ok).toBe(true);
    expect(r.shortfalls).toEqual([]);
    const total = r.lines.reduce((a, l) => a + l.dmPct, 0);
    expect(total).toBeCloseTo(100, 4);
    expect(r.analysis.cp).toBeGreaterThanOrEqual(t.cp - 0.1);
    expect(r.analysis.me).toBeGreaterThanOrEqual(t.me - 0.02);
    expect(r.analysis.forage).toBeGreaterThanOrEqual(t.forageMin - 0.5);
    const cs = r.lines.find((l) => l.feed.id === "cotton-seed-cake-undec");
    expect(cs?.dmPct ?? 0).toBeLessThanOrEqual(20.0001);
    expect(r.costPerAnimalDay).toBeGreaterThan(0);
  });

  it("reports protein shortfall when only straw and maize are given", () => {
    const t = computeTargets(defaultAnimal("kids"));
    const r = formulate(byId, sel([["wheat-straw", 25], ["maize-yellow", 85]]), t);
    expect(r.ok).toBe(true);
    expect(r.shortfalls.map((s) => s.key)).toContain("cp");
  });

  it("never uses urea for kids", () => {
    const t = computeTargets(defaultAnimal("kids"));
    const r = formulate(byId, sel([["wheat-straw", 25], ["maize-yellow", 85], ["urea", 10]]), t);
    expect(r.lines.find((l) => l.feed.id === "urea")).toBeUndefined();
  });

  it("errors when limits cannot reach 100%", () => {
    const t = computeTargets(defaultAnimal("maintenance"));
    const r = formulate(byId, sel([["urea", 10], ["molasses", 45]]), t);
    expect(r.ok).toBe(false);
  });

  it("makes a wanda with no roughage", () => {
    const t = wandaTargets("fattening");
    const r = formulate(
      byId,
      sel([
        ["maize-yellow", 85],
        ["cotton-seed-cake-undec", 95],
        ["canola-meal-rapseed-meal", 110],
        ["wheat-bran", 70],
        ["calcium-carbonate", 30],
        ["mineral-mix", 250],
      ]),
      t,
      2,
    );
    expect(r.ok).toBe(true);
    expect(r.shortfalls).toEqual([]);
    expect(r.analysis.cp).toBeGreaterThanOrEqual(15.9);
  });
});

describe("checkMix", () => {
  const t = computeTargets(defaultAnimal("fattening"));
  const mix = [
    { feedId: "wheat-straw", price: 25, kg: 20 },
    { feedId: "berseem-full-bloom", price: 8, kg: 40 },
    { feedId: "maize-yellow", price: 85, kg: 25 },
    { feedId: "wheat-bran", price: 70, kg: 15 },
  ];

  it("reports the farmer's own kg as % as fed and per animal", () => {
    const r = checkMix(byId, mix, t, 10);
    expect(r.ok).toBe(true);
    const pct = Object.fromEntries(r.lines.map((l) => [l.feed.id, l.asFedPct]));
    expect(pct["berseem-full-bloom"]).toBeCloseTo(40, 5);
    expect(pct["wheat-straw"]).toBeCloseTo(20, 5);
    expect(r.lines.reduce((a, l) => a + l.dmPct, 0)).toBeCloseTo(100, 5);
    expect(r.costPerKgAsFed).toBeCloseTo((20 * 25 + 40 * 8 + 25 * 85 + 15 * 70) / 100, 5);
    // each animal gets its required DM per day from this mix
    const dmDay = r.lines.reduce((a, l) => a + l.asFedKg * (l.feed.dm / 100), 0);
    expect(dmDay).toBeCloseTo(t.dmiKg, 5);
  });

  it("treats the kg as one batch: a big batch lasts longer, it is not eaten in a day", () => {
    const small = checkMix(byId, mix, t, 10);
    const big = checkMix(byId, mix.map((m) => ({ ...m, kg: m.kg * 6 })), t, 10);
    expect(big.batchKg).toBeCloseTo(600, 5);
    expect(big.batchDays!).toBeCloseTo(small.batchDays! * 6, 5);
    expect(big.lines[0].asFedKg).toBeCloseTo(small.lines[0].asFedKg, 5);
    expect(big.shortfalls.map((s) => s.key)).toEqual(small.shortfalls.map((s) => s.key));
  });

  it("ignores ingredients with no kg and errors when nothing is entered", () => {
    expect(checkMix(byId, [{ feedId: "wheat-straw", price: 0 }], t, 1).ok).toBe(false);
  });
});

describe("balance my mix", () => {
  it("meets the requirement while staying close to the farmer's mix", () => {
    const t = computeTargets(defaultAnimal("fattening"));
    const mix = [
      { feedId: "wheat-straw", price: 25, kg: 20 },
      { feedId: "berseem-full-bloom", price: 8, kg: 40 },
      { feedId: "maize-yellow", price: 85, kg: 25 },
      { feedId: "wheat-bran", price: 70, kg: 15 },
      { feedId: "cotton-seed-cake-undec", price: 95, kg: 5 },
      { feedId: "calcium-carbonate", price: 30, kg: 0 },
    ];
    const own = checkMix(byId, mix, t, 10);
    expect(own.shortfalls.length).toBeGreaterThan(0);
    const anchor = Object.fromEntries(own.lines.map((l) => [l.feed.id, l.dmPct / 100]));
    const bal = formulate(byId, mix, t, 1, anchor);
    expect(bal.ok).toBe(true);
    expect(bal.shortfalls.filter((s) => ["cp", "me", "ca", "caP"].includes(s.key))).toEqual([]);
    // the least-cost answer moves further from the farmer's mix than the balanced one
    const dist = (r: typeof bal) =>
      own.lines.reduce((a, l) => a + Math.abs((r.lines.find((x) => x.feed.id === l.feed.id)?.dmPct ?? 0) - l.dmPct), 0);
    expect(dist(bal)).toBeLessThanOrEqual(dist(formulate(byId, mix, t)) + 1e-6);
  });
});

it("checkMix names an ingredient with no DM instead of dropping it", () => {
  const t = computeTargets(defaultAnimal("fattening"));
  const own = { ...byId.get("wheat-straw")!, id: "custom-x", name: "Mongi ka kara", dm: 0, custom: true };
  const m = new Map(byId).set(own.id, own);
  const r = checkMix(m, [{ feedId: "custom-x", price: 0, kg: 10 }, { feedId: "maize-yellow", price: 0, kg: 5 }], t, 1);
  expect(r.ok).toBe(false);
  expect(r.error).toContain("Mongi ka kara");
});
