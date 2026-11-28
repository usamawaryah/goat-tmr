import raw from "../data/feeds.json";
import type { Feed, FeedGroup } from "./types";

export const DEFAULT_FEEDS = raw as Feed[];

export const GROUP_LABELS: Record<FeedGroup, string> = {
  wanda: "Wanda (concentrate)",
  green: "Green fodder",
  silage: "Silage",
  dry: "Dry fodder (straw, hay)",
  grain: "Grains",
  protein: "Oil cakes and meals",
  byproduct: "By-products",
  animal: "Animal protein",
  fat: "Fats and oils",
  mineral: "Minerals",
  additive: "Additives",
};

export const GROUP_ORDER: FeedGroup[] = [
  "wanda",
  "green",
  "silage",
  "dry",
  "grain",
  "protein",
  "byproduct",
  "animal",
  "fat",
  "mineral",
  "additive",
];

/** Groups allowed when making a wanda (concentrate): no roughage, no other wanda. */
export const WANDA_GROUPS = new Set<FeedGroup>([
  "grain",
  "protein",
  "byproduct",
  "animal",
  "fat",
  "mineral",
  "additive",
]);
