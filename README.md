# Goat TMR Calculator

Least-cost total mixed ration (TMR) and wanda (concentrate) formulation for goats.

1. Pick the goat category: adult, pregnant, milking, kids, Eid fattening or breeding buck.
2. Enter weight, number of animals and category details (milk, pregnancy stage, daily gain or the Eid planner).
3. Tick the ingredients you have and type their rates (Rs per kg as bought).
4. The app finds the cheapest mix that meets protein, energy, calcium, phosphorus, fiber and roughage needs,
   and shows % as fed, % dry matter, kg per animal per day, kg for the whole batch and a report card.
   If a need cannot be met, it says what is short and what to add.

Make a wanda first (Make Wanda tab), save it as an ingredient, then use it with fodder in Make TMR.

## Data

- `src/data/feeds.json`: feed library from Dr Umair's sheet, values on dry matter basis, with obvious errors
  corrected (`corrected: true`) and safety limits (`maxPct`, % of ration DM). Regenerate with
  `python3 scripts/build-feeds.py <sheet.xlsx> src/data/feeds.json`.
- `src/lib/requirements.ts`: requirements simplified from NRC (2007) Nutrient Requirements of Small Ruminants.
- `src/lib/solver.ts`: linear programming (javascript-lp-solver) on dry matter fractions, with soft nutrient
  targets so the closest mix and its shortfalls can be reported.

Saved formulas, own ingredients, edited values and rates are kept in the browser (localStorage) for now, so they do not
show in another browser or device. Ingredients everyone needs belong in `feeds.json` (via the script); `aliases` are other
spellings, and a farmer's own copy with the same name replaces such a built-in one.

## Develop

```bash
npm install
npm run dev     # http://localhost:3000
npm test
npm run build
```

Deploy: import the repository in Vercel (framework preset: Next.js), no settings needed.
