import { describe, expect, it } from "vitest";
import { DEFAULT_FEEDS } from "../src/lib/feeds";
import { matchesFeed, mergedFeeds, type AppData } from "../src/lib/storage";

const empty: AppData = { overrides: {}, customFeeds: [], prices: {}, history: [] };
const builtIn = DEFAULT_FEEDS.find((f) => f.id === "mongi-ka-kara")!;

describe("mergedFeeds", () => {
  it("has mongi ka kara and masar ka missa in a browser with no saved data", () => {
    const names = mergedFeeds(empty).map((f) => f.name);
    expect(names).toContain("Mongi ka kara");
    expect(names).toContain("Masar ka missa");
  });

  it("shows only the farmer's own copy when they added one", () => {
    for (const name of ["Mongi ka kara", " mongi  KA kara ", "Monji ka kara"]) {
      const own = { ...builtIn, id: "custom-1", name, cp: 9, custom: true };
      const hits = mergedFeeds({ ...empty, customFeeds: [own] }).filter((f) => matchesFeed(f, "ka kara") && f.id !== "masar-ka-missa");
      expect(hits.map((f) => f.id)).toEqual(["custom-1"]);
    }
  });
});

it("finds an ingredient by another spelling", () => {
  expect(DEFAULT_FEEDS.filter((f) => matchesFeed(f, "monji")).map((f) => f.id)).toEqual(["mongi-ka-kara"]);
  expect(DEFAULT_FEEDS.filter((f) => matchesFeed(f, "masoor")).map((f) => f.id)).toEqual(["masar-ka-missa"]);
});
