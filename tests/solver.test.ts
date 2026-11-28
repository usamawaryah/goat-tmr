import { describe, expect, it } from "vitest";
import { DEFAULT_FEEDS } from "../src/lib/feeds";
import { computeTargets, defaultAnimal, wandaTargets } from "../src/lib/requirements";
import { formulate } from "../src/lib/solver";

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
