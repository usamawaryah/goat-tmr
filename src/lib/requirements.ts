import type { AnimalInput, CategoryId, Targets } from "./types";

/**
 * Daily nutrient requirements for goats, simplified from NRC (2007)
 * "Nutrient Requirements of Small Ruminants". Energy is metabolizable
 * energy (ME), protein is crude protein (CP). Values are on dry matter basis.
 */

export const CATEGORIES: { id: CategoryId; label: string; hint: string }[] = [
  { id: "maintenance", label: "Adult (maintenance)", hint: "Dry, non-pregnant adult goats" },
  { id: "pregnant", label: "Pregnant", hint: "Early or last 6 weeks of pregnancy" },
  { id: "lactating", label: "Milking (lactating)", hint: "Does in milk" },
  { id: "kids", label: "Kids (growing)", hint: "Weaned growing kids" },
  { id: "fattening", label: "Eid fattening", hint: "Qurbani animals on a fattening diet" },
  { id: "buck", label: "Breeding buck", hint: "Intact breeding males" },
];

const MEm = 0.115; // Mcal ME per kg BW^0.75 per day
const CPm = 6.0; // g CP per kg BW^0.75 per day

export function defaultAnimal(category: CategoryId): AnimalInput {
  const base: AnimalInput = {
    category,
    weight: 40,
    adg: 0,
    pregnancyStage: "late",
    fetuses: 2,
    milkKg: 1.5,
    milkFat: 4,
    breedingSeason: true,
  };
  if (category === "kids") return { ...base, weight: 15, adg: 100 };
  if (category === "fattening") return { ...base, weight: 30, adg: 150, daysToEid: 90 };
  if (category === "buck") return { ...base, weight: 60 };
  return base;
}

/** Average daily gain implied by the Eid planner, in g/day. */
export function plannerAdg(a: AnimalInput): number | null {
  if (!a.targetWeight || !a.daysToEid || a.daysToEid <= 0) return null;
  return Math.max(0, ((a.targetWeight - a.weight) * 1000) / a.daysToEid);
}

export function computeTargets(a: AnimalInput): Targets {
  const bw = Math.max(1, a.weight);
  const mw = Math.pow(bw, 0.75);
  let me = MEm * mw;
  let cp = CPm * mw;
  let dmiPct = 2.5;
  let ca = 0.3,
    p = 0.2,
    caPMin = 1.5,
    caPMax = 3,
    ndfMin = 30,
    forageMin = 60,
    forageMax = 100;
  let ureaAllowed = true;

  switch (a.category) {
    case "maintenance":
      break;
    case "pregnant": {
      const n = Math.min(3, Math.max(1, a.fetuses));
      if (a.pregnancyStage === "early") {
        me *= 1.1;
        cp += 10;
        dmiPct = 2.8;
        ca = 0.35;
        p = 0.22;
        forageMin = 55;
      } else {
        me *= [1, 1.4, 1.65, 1.8][n];
        cp += 35 * n;
        dmiPct = 3.0;
        ca = 0.5;
        p = 0.3;
        forageMin = 50;
      }
      break;
    }
    case "lactating": {
      const fcm = a.milkKg * (0.4 + 0.15 * (a.milkFat || 4)); // 4% fat corrected milk
      me += 1.25 * fcm;
      cp += 80 * fcm;
      dmiPct = 3.0 + (33 * a.milkKg) / bw; // +0.33 kg DM per kg milk
      ca = 0.55;
      p = 0.35;
      ndfMin = 28;
      forageMin = 45;
      break;
    }
    case "kids": {
      me += 0.006 * a.adg;
      cp += 0.45 * a.adg;
      dmiPct = bw < 10 ? 4.0 : 3.5;
      ca = 0.55;
      p = 0.32;
      ndfMin = 25;
      forageMin = 40;
      ureaAllowed = false;
      break;
    }
    case "fattening": {
      me += 0.0075 * a.adg; // fattening gain carries more fat, so more energy per gram
      cp += 0.5 * a.adg;
      dmiPct = 3.5;
      ca = 0.45;
      p = 0.28;
      caPMin = 2; // males: urinary stone prevention
      ndfMin = 25;
      forageMin = 30;
      break;
    }
    case "buck": {
      me *= a.breedingSeason ? 1.15 * 1.1 : 1.15;
      cp *= a.breedingSeason ? 1.2 : 1.1;
      dmiPct = a.breedingSeason ? 2.8 : 2.6;
      ca = 0.35;
      p = 0.22;
      caPMin = 2;
      forageMin = 55;
      break;
    }
  }

  const dmiKg = (bw * dmiPct) / 100;
  return {
    dmiKg: round(dmiKg, 3),
    cp: round((cp / (dmiKg * 1000)) * 100, 1),
    me: round(me / dmiKg, 2),
    ca,
    p,
    caPMin,
    caPMax,
    ndfMin,
    eeMax: 6,
    forageMin,
    forageMax,
    ureaAllowed,
    meDaily: round(me, 2),
    cpDaily: Math.round(cp),
  };
}

/** Default nutrient targets for a concentrate (wanda) per category. */
export function wandaTargets(category: CategoryId): Targets {
  const cp: Record<CategoryId, number> = {
    maintenance: 14,
    buck: 15,
    pregnant: 16,
    lactating: 18,
    kids: 18,
    fattening: 16,
  };
  const male = category === "buck" || category === "fattening";
  return {
    dmiKg: 0,
    cp: cp[category],
    me: 2.8,
    ca: 0.8,
    p: 0.5,
    caPMin: male ? 2 : 1.5,
    caPMax: 3,
    ndfMin: 0,
    eeMax: 7,
    forageMin: 0,
    forageMax: 0,
    ureaAllowed: category !== "kids",
  };
}

function round(n: number, d: number) {
  const f = Math.pow(10, d);
  return Math.round(n * f) / f;
}
