export type Mode = "tmr" | "wanda" | "check";

export type FeedGroup =
  | "grain"
  | "protein"
  | "byproduct"
  | "animal"
  | "green"
  | "silage"
  | "dry"
  | "fat"
  | "mineral"
  | "additive"
  | "wanda";

/** Nutrients are on dry matter basis, except dm itself (% of as-fed). */
export interface Feed {
  id: string;
  name: string;
  group: FeedGroup;
  dm: number;
  cp: number;
  ee: number;
  cf: number;
  ndf: number;
  adf: number;
  ash: number;
  tdn: number;
  me: number; // Mcal/kg DM
  nel: number;
  nem: number;
  neg: number;
  ca: number;
  p: number;
  maxPct?: number; // safety limit, % of ration DM
  warning?: string;
  corrected?: boolean;
  added?: boolean;
  custom?: boolean;
  aliases?: string[]; // other spellings, for search
}

export type CategoryId =
  | "maintenance"
  | "pregnant"
  | "lactating"
  | "kids"
  | "fattening"
  | "buck";

export interface AnimalInput {
  category: CategoryId;
  weight: number; // kg
  adg: number; // g/day (kids, fattening)
  pregnancyStage: "early" | "late";
  fetuses: number;
  milkKg: number;
  milkFat: number;
  breedingSeason: boolean;
  // fattening planner
  targetWeight?: number;
  daysToEid?: number;
}

/** Targets for the ration, all on DM basis. */
export interface Targets {
  dmiKg: number; // kg DM per animal per day (0 for wanda)
  cp: number; // % min
  me: number; // Mcal/kg DM min
  ca: number; // % min
  p: number; // % min
  caPMin: number;
  caPMax: number;
  ndfMin: number; // %
  eeMax: number; // %
  forageMin: number; // % of DM from green, silage, dry
  forageMax: number; // %
  ureaAllowed: boolean;
  // daily totals for the report card
  meDaily?: number;
  cpDaily?: number;
}

export interface Selection {
  feedId: string;
  price: number; // Rs per kg as fed
  minPct?: number; // % of DM, optional
  maxPct?: number; // % of DM, optional user limit
  kg?: number; // "Check my mix": kg as fed that the farmer actually put in the batch
}

export interface SolvedLine {
  feed: Feed;
  price: number;
  dmPct: number; // % of ration DM
  asFedPct: number; // % of ration as fed
  dmKg: number; // per animal per day
  asFedKg: number; // per animal per day
}

export interface Shortfall {
  key: string;
  label: string;
  need: number;
  got: number;
  unit: string;
  advice: string;
}

export interface Analysis {
  cp: number;
  me: number;
  tdn: number;
  ca: number;
  p: number;
  ndf: number;
  adf: number;
  ee: number;
  ash: number;
  dm: number; // DM % of the as-fed mix
  forage: number;
  nel: number;
  nem: number;
  neg: number;
  cf: number;
}

export interface SolveResult {
  ok: boolean;
  error?: string;
  lines: SolvedLine[];
  analysis: Analysis;
  shortfalls: Shortfall[];
  costPerKgAsFed: number;
  costPerKgDM: number;
  costPerAnimalDay: number;
  /** "Check my mix": the farmer's whole batch, kg as fed. */
  batchKg?: number;
  /** "Check my mix": days the batch lasts for the number of animals, at the required intake. */
  batchDays?: number;
}
