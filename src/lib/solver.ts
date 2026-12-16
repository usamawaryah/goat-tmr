import solver from "javascript-lp-solver";
import type { Analysis, Feed, Selection, Shortfall, SolveResult, SolvedLine, Targets } from "./types";

export const FORAGE_GROUPS = new Set(["green", "silage", "dry"]);
export const isForage = (f: Feed) => FORAGE_GROUPS.has(f.group);

const PENALTY = {
  cp: 1e5,
  me: 1e6,
  ca: 1e6,
  p: 1e6,
  ndf: 1e4,
  forage: 1e4,
  forageMax: 1e4,
  ee: 1e4,
  caPLo: 1e5,
  caPHi: 1e5,
};

/**
 * Cost of moving one whole unit (100% of DM) away from the farmer's share.
 * Far below the nutrient penalties, so needs are met first, then the mix
 * stays as close to the farmer's own as possible.
 */
const ANCHOR_WEIGHT = 1000;

/** Price per kg of dry matter from price per kg as fed. */
export const pricePerKgDM = (price: number, dm: number) => (dm > 0 ? price / (dm / 100) : 0);

/**
 * Least-cost formulation on dry matter basis. Each feed variable is its
 * fraction of ration DM. Nutrient targets are soft (with heavy penalties)
 * so that the solver always returns the closest mix and we can report
 * exactly which nutrient is short. Safety and user limits are hard.
 */
export function formulate(
  feedsById: Map<string, Feed>,
  selections: Selection[],
  t: Targets,
  /** Wanda is roughly half of a TMR, so ration safety limits double inside a wanda. */
  limitScale = 1,
  /**
   * "Balance my mix": the farmer's own share of each feed (fraction of DM, by
   * feed id). The solver then stays as close as it can to these shares while
   * meeting the requirement, instead of chasing the lowest cost.
   */
  anchor?: Record<string, number>,
): SolveResult {
  const items = selections
    .map((s) => ({ s, f: feedsById.get(s.feedId) }))
    .filter((x): x is { s: Selection; f: Feed } => !!x.f && x.f.dm > 0)
    .filter((x) => t.ureaAllowed || x.f.id !== "urea");

  const empty: SolveResult = {
    ok: false,
    lines: [],
    analysis: analyze([]),
    shortfalls: [],
    costPerKgAsFed: 0,
    costPerKgDM: 0,
    costPerAnimalDay: 0,
  };
  if (items.length === 0) return { ...empty, error: "Select at least one ingredient." };

  const maxOf = (f: Feed, s: Selection) =>
    Math.min(100, s.maxPct ?? 100, f.maxPct != null ? f.maxPct * limitScale : 100);
  const sumMax = items.reduce((a, { f, s }) => a + maxOf(f, s), 0);
  if (sumMax < 100) {
    return {
      ...empty,
      error:
        "The selected ingredients cannot make up a full ration because of their safety limits (for example urea, molasses or minerals). Add a main ingredient such as straw, green fodder, grain or wanda.",
    };
  }
  const sumMin = items.reduce((a, { s }) => a + (s.minPct ?? 0), 0);
  if (sumMin > 100) return { ...empty, error: "Minimum percentages add up to more than 100%." };

  const constraints: Record<string, { min?: number; max?: number; equal?: number }> = {
    total: { equal: 1 },
    cp: { min: t.cp },
    me: { min: t.me },
    ca: { min: t.ca },
    p: { min: t.p },
    caPLo: { min: 0 },
    caPHi: { max: 0 },
    ee: { max: t.eeMax },
  };
  if (t.ndfMin > 0) constraints.ndf = { min: t.ndfMin };
  if (t.forageMin > 0) constraints.forage = { min: t.forageMin };
  if (t.forageMax < 100) constraints.forageMax = { max: t.forageMax };

  const variables: Record<string, Record<string, number>> = {};
  items.forEach(({ f, s }, i) => {
    const v: Record<string, number> = {
      // with an anchor, cost only breaks ties between equally close mixes
      cost: pricePerKgDM(s.price, f.dm) * (anchor ? 0.01 : 1),
      total: 1,
      cp: f.cp,
      me: f.me,
      ca: f.ca,
      p: f.p,
      caPLo: f.ca - t.caPMin * f.p,
      caPHi: f.ca - t.caPMax * f.p,
      ee: f.ee,
      ndf: f.ndf,
      forage: isForage(f) ? 100 : 0,
      forageMax: isForage(f) ? 100 : 0,
    };
    const mx = maxOf(f, s);
    if (mx < 100) {
      v[`max${i}`] = 1;
      constraints[`max${i}`] = { max: mx / 100 };
    }
    if (s.minPct && s.minPct > 0) {
      v[`min${i}`] = 1;
      constraints[`min${i}`] = { min: s.minPct / 100 };
    }
    if (anchor) {
      // x - up + down = farmer's share; every point of change costs ANCHOR_WEIGHT
      v[`dev${i}`] = 1;
      constraints[`dev${i}`] = { equal: anchor[f.id] ?? 0 };
      variables[`up${i}`] = { cost: ANCHOR_WEIGHT, [`dev${i}`]: -1 };
      variables[`dn${i}`] = { cost: ANCHOR_WEIGHT, [`dev${i}`]: 1 };
    }
    variables[`x${i}`] = v;
  });

  // Slack variables: shortfall for minimums (+1), excess for maximums (-1).
  const slack = (key: keyof typeof PENALTY, coef: number) => {
    if (!constraints[key]) return;
    variables[`d_${key}`] = { cost: PENALTY[key], [key]: coef };
  };
  slack("cp", 1);
  slack("me", 1);
  slack("ca", 1);
  slack("p", 1);
  slack("caPLo", 1);
  slack("caPHi", -1);
  slack("ee", -1);
  slack("ndf", 1);
  slack("forage", 1);
  slack("forageMax", -1);

  const res = solver.Solve({ optimize: "cost", opType: "min", constraints, variables }) as Record<
    string,
    number | boolean
  >;
  if (!res.feasible) {
    return { ...empty, error: "No mix is possible with these limits. Relax a minimum or maximum, or add ingredients." };
  }

  const x = items.map((_, i) => Math.max(0, Number(res[`x${i}`] ?? 0)));
  const sum = x.reduce((a, b) => a + b, 0) || 1;
  const parts = items
    .map(({ f, s }, i) => ({ f, price: s.price, frac: x[i] / sum }))
    .filter((p) => p.frac > 1e-5);

  return buildResult(parts, t);
}

export function buildResult(
  parts: { f: Feed; price: number; frac: number }[],
  t: Targets,
): SolveResult {
  const asFedRaw = parts.map((p) => p.frac / (p.f.dm / 100));
  const asFedTotal = asFedRaw.reduce((a, b) => a + b, 0) || 1;
  const dmi = t.dmiKg;
  const lines: SolvedLine[] = parts
    .map((p, i) => ({
      feed: p.f,
      price: p.price,
      dmPct: p.frac * 100,
      asFedPct: (asFedRaw[i] / asFedTotal) * 100,
      dmKg: p.frac * dmi,
      asFedKg: (p.frac * dmi) / (p.f.dm / 100),
    }))
    .sort((a, b) => b.asFedPct - a.asFedPct);

  const analysis = analyze(parts.map((p) => ({ f: p.f, frac: p.frac })));
  const costPerKgDM = parts.reduce((a, p) => a + p.frac * pricePerKgDM(p.price, p.f.dm), 0);
  const costPerKgAsFed = lines.reduce((a, l) => a + (l.asFedPct / 100) * l.price, 0);
  const costPerAnimalDay = lines.reduce((a, l) => a + l.asFedKg * l.price, 0);

  return {
    ok: true,
    lines,
    analysis,
    shortfalls: findShortfalls(analysis, t),
    costPerKgAsFed,
    costPerKgDM,
    costPerAnimalDay,
  };
}

export function analyze(parts: { f: Feed; frac: number }[]): Analysis {
  const w = (k: keyof Feed) => parts.reduce((a, p) => a + p.frac * Number(p.f[k] || 0), 0);
  const inv = parts.reduce((a, p) => a + p.frac / (p.f.dm / 100), 0);
  return {
    cp: w("cp"),
    me: w("me"),
    tdn: w("tdn"),
    ca: w("ca"),
    p: w("p"),
    ndf: w("ndf"),
    adf: w("adf"),
    ee: w("ee"),
    ash: w("ash"),
    cf: w("cf"),
    nel: w("nel"),
    nem: w("nem"),
    neg: w("neg"),
    dm: inv > 0 ? 100 / inv : 0,
    forage: parts.reduce((a, p) => a + (isForage(p.f) ? p.frac * 100 : 0), 0),
  };
}

export function findShortfalls(a: Analysis, t: Targets): Shortfall[] {
  const out: Shortfall[] = [];
  const short = (key: string, label: string, need: number, got: number, unit: string, advice: string, tol: number) => {
    if (got < need - tol) out.push({ key, label, need, got, unit, advice });
  };
  short("cp", "Crude protein", t.cp, a.cp, "%", "Add a protein source: cotton seed cake, canola meal, soybean meal, guar meal, or green berseem/lucerne.", 0.1);
  short("me", "Energy (ME)", t.me, a.me, "Mcal/kg", "Add energy: maize, wheat, barley, molasses or wanda, and use less straw.", 0.02);
  short("ca", "Calcium", t.ca, a.ca, "%", "Add calcium carbonate (limestone), DCP or berseem/lucerne.", 0.01);
  short("p", "Phosphorus", t.p, a.p, "%", "Add DCP, wheat bran or rice polishing.", 0.01);
  if (t.ndfMin > 0) short("ndf", "Fiber (NDF)", t.ndfMin, a.ndf, "%", "Add straw, hay or green fodder for rumen health.", 0.5);
  if (t.forageMin > 0) short("forage", "Roughage share", t.forageMin, a.forage, "%", "Add more straw, hay, silage or green fodder.", 0.5);
  if (a.p > 0) {
    const r = a.ca / a.p;
    if (r < t.caPMin - 0.05)
      out.push({ key: "caP", label: "Ca : P ratio", need: t.caPMin, got: r, unit: ": 1", advice: "Add calcium carbonate. Low Ca:P causes urinary stones in males." });
    if (r > t.caPMax + 0.05)
      out.push({ key: "caPHi", label: "Ca : P ratio (too high)", need: t.caPMax, got: r, unit: ": 1", advice: "Add a phosphorus source such as DCP or wheat bran." });
  }
  if (a.ee > t.eeMax + 0.1)
    out.push({ key: "ee", label: "Fat (too high)", need: t.eeMax, got: a.ee, unit: "%", advice: "Use less oil, rice polishing or high-fat cakes." });
  if (t.forageMax < 100 && a.forage > t.forageMax + 0.5)
    out.push({ key: "forageMax", label: "Roughage (too high)", need: t.forageMax, got: a.forage, unit: "%", advice: "Wanda should not contain roughage." });
  return out;
}

/**
 * "Check my mix": the farmer enters the kg (as fed) of each ingredient they
 * actually mixed. No optimisation: work out each ingredient's share, kg per
 * animal per day, and how the mix compares with the requirement.
 */
export function checkMix(
  feedsById: Map<string, Feed>,
  selections: Selection[],
  t: Targets,
  animals: number,
  days: number,
): SolveResult {
  const items = selections
    .map((s) => ({ s, f: feedsById.get(s.feedId), kg: Math.max(0, s.kg ?? 0) }))
    .filter((x): x is { s: Selection; f: Feed; kg: number } => !!x.f && x.f.dm > 0 && x.kg > 0);
  const empty: SolveResult = {
    ok: false,
    lines: [],
    analysis: analyze([]),
    shortfalls: [],
    costPerKgAsFed: 0,
    costPerKgDM: 0,
    costPerAnimalDay: 0,
  };
  // An ingredient the farmer mixed must never drop out silently: if it has no DM %, say so.
  const noDm = selections
    .filter((s) => (s.kg ?? 0) > 0)
    .map((s) => feedsById.get(s.feedId))
    .filter((f): f is Feed => !!f && !(Number(f.dm) > 0));
  if (noDm.length > 0)
    return {
      ...empty,
      error: `${noDm.map((f) => f.name).join(", ")}: dry matter (DM %) is empty or 0. Open the Ingredients tab, edit it and fill DM % (for example about 90 for dry fodder, 20 to 25 for green fodder).`,
    };
  if (items.length === 0) return { ...empty, error: "Type the kg you mixed for at least one ingredient." };

  const head = Math.max(1, animals) * Math.max(1, days);
  const totalAsFed = items.reduce((a, x) => a + x.kg, 0);
  const dmKgOf = (x: { f: Feed; kg: number }) => (x.kg * x.f.dm) / 100;
  const totalDM = items.reduce((a, x) => a + dmKgOf(x), 0);

  const lines: SolvedLine[] = items
    .map((x) => ({
      feed: x.f,
      price: x.s.price,
      dmPct: (dmKgOf(x) / totalDM) * 100,
      asFedPct: (x.kg / totalAsFed) * 100,
      dmKg: dmKgOf(x) / head,
      asFedKg: x.kg / head,
    }))
    .sort((a, b) => b.asFedPct - a.asFedPct);

  const analysis = analyze(items.map((x) => ({ f: x.f, frac: dmKgOf(x) / totalDM })));
  const totalCost = items.reduce((a, x) => a + x.kg * x.s.price, 0);
  const dmPerAnimal = totalDM / head;
  const shortfalls = findShortfalls(analysis, t);
  if (t.dmiKg > 0) {
    if (dmPerAnimal < t.dmiKg * 0.9)
      shortfalls.push({
        key: "dmiLo",
        label: "Feed per animal (too little)",
        need: t.dmiKg,
        got: dmPerAnimal,
        unit: " kg DM",
        advice: "The batch is not enough for this many animals and days. Mix more, or the animals will eat less than they need.",
      });
    if (dmPerAnimal > t.dmiKg * 1.2)
      shortfalls.push({
        key: "dmiHi",
        label: "Feed per animal (more than they can eat)",
        need: t.dmiKg,
        got: dmPerAnimal,
        unit: " kg DM",
        advice: "Goats cannot eat this much; expect leftovers. Mix less, or it will last more days.",
      });
  }
  return {
    ok: true,
    lines,
    analysis,
    shortfalls: [...shortfalls, ...findExcess(analysis, t)],
    costPerKgAsFed: totalCost / totalAsFed,
    costPerKgDM: totalCost / totalDM,
    costPerAnimalDay: totalCost / head,
    dmPerAnimal,
  };
}

/** Nutrients well above need: wasted money, and for protein and energy, health risks. */
export function findExcess(a: Analysis, t: Targets): Shortfall[] {
  const out: Shortfall[] = [];
  if (t.cp > 0 && a.cp > t.cp + 4)
    out.push({ key: "cpHi", label: "Crude protein (much more than needed)", need: t.cp, got: a.cp, unit: "%", advice: "Extra protein is wasted money and passes out as urea. Use less oil cake or berseem, or more grain or straw." });
  if (t.me > 0 && a.me > t.me + 0.4 && a.forage < 40)
    out.push({ key: "meHi", label: "Energy (very high, low roughage)", need: t.me, got: a.me, unit: "Mcal/kg", advice: "Too much grain with little roughage can cause acidosis (bloat, diarrhoea). Add straw or green fodder and bring grain down slowly." });
  return out;
}
