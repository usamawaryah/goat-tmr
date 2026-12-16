"use client";
import { useMemo, useState } from "react";
import { CATEGORIES, computeTargets, defaultAnimal, plannerAdg, wandaTargets } from "@/lib/requirements";
import { checkMix, formulate } from "@/lib/solver";
import { WANDA_GROUPS } from "@/lib/feeds";
import { newId, type Store } from "@/lib/storage";
import type { Mode, AnimalInput, CategoryId, Feed, Selection, SolveResult, Targets } from "@/lib/types";
import IngredientPicker from "./IngredientPicker";
import ResultView from "./ResultView";
import TargetsEditor from "./TargetsEditor";

interface Props {
  mode: Mode;
  feeds: Feed[];
  store: Store;
  onSaved: () => void;
}

export default function Formulator({ mode, feeds, store, onSaved }: Props) {
  const [category, setCategory] = useState<CategoryId>("fattening");
  const [animal, setAnimal] = useState<AnimalInput>(defaultAnimal("fattening"));
  const [animals, setAnimals] = useState(10);
  const [days, setDays] = useState(1);
  const [batchKg, setBatchKg] = useState(100);
  const [selected, setSelected] = useState<Selection[]>([]);
  const [override, setOverride] = useState<Partial<Targets>>({});
  const [result, setResult] = useState<SolveResult | null>(null);
  const [balanced, setBalanced] = useState<SolveResult | null>(null);

  const feedsById = useMemo(() => new Map(feeds.map((f) => [f.id, f])), [feeds]);
  const available = useMemo(
    () => (mode === "wanda" ? feeds.filter((f) => WANDA_GROUPS.has(f.group)) : feeds),
    [feeds, mode],
  );

  const planned = plannerAdg(animal);
  const effectiveAnimal: AnimalInput =
    planned != null && (category === "fattening" || category === "kids") ? { ...animal, adg: Math.round(planned) } : animal;
  const baseTargets = mode === "wanda" ? wandaTargets(category) : computeTargets(effectiveAnimal);
  const targets: Targets = { ...baseTargets, ...override };

  const pickCategory = (c: CategoryId) => {
    setCategory(c);
    setAnimal({ ...defaultAnimal(c), weight: c === "kids" || c === "buck" ? defaultAnimal(c).weight : animal.weight });
    setOverride({});
    setResult(null);
    setBalanced(null);
  };

  const set = <K extends keyof AnimalInput>(k: K, v: AnimalInput[K]) => {
    setAnimal((a) => ({ ...a, [k]: v }));
    setResult(null);
    setBalanced(null);
  };

  const run = () => {
    // remember rates for next time
    store.update((d) => ({
      ...d,
      prices: { ...d.prices, ...Object.fromEntries(selected.map((s) => [s.feedId, s.price])) },
    }));
    setBalanced(null);
    setResult(
      mode === "check"
        ? checkMix(feedsById, selected, targets, animals)
        : formulate(feedsById, selected, targets, mode === "wanda" ? 2 : 1),
    );
    setTimeout(() => document.getElementById("result")?.scrollIntoView({ behavior: "smooth" }), 50);
  };

  /** Keep the farmer's ingredients and proportions, and fix only what the requirement needs. */
  const balance = () => {
    if (!result?.ok) return;
    const anchor = Object.fromEntries(result.lines.map((l) => [l.feed.id, l.dmPct / 100]));
    const b = formulate(feedsById, selected, targets, 1, anchor);
    if (b.ok && result.batchKg != null && targets.dmiKg > 0) {
      // same batch size as the farmer's, so the kg are easy to compare
      b.batchKg = result.batchKg;
      b.batchDays = (result.batchKg * b.analysis.dm) / 100 / (targets.dmiKg * Math.max(1, animals));
    }
    setBalanced(b);
    setTimeout(() => document.getElementById("balanced")?.scrollIntoView({ behavior: "smooth" }), 50);
  };

  const saveFormula = (name: string, res: SolveResult | null = result, m: Mode = mode) => {
    if (!res) return;
    store.update((d) => ({
      ...d,
      history: [
        {
          id: newId(),
          name,
          date: new Date().toISOString(),
          mode: m,
          animal: effectiveAnimal,
          targets,
          selections: selected,
          animals: mode === "wanda" ? batchKg : animals,
          days: mode === "wanda" ? 1 : days,
          result: res,
        },
        ...d.history,
      ],
    }));
    onSaved();
  };

  const saveAsIngredient = (name: string) => {
    if (!result) return;
    const a = result.analysis;
    const id = "wanda-" + newId();
    const feed: Feed = {
      id,
      name,
      group: "wanda",
      dm: round(a.dm),
      cp: round(a.cp),
      ee: round(a.ee),
      cf: round(a.cf),
      ndf: round(a.ndf),
      adf: round(a.adf),
      ash: round(a.ash),
      tdn: round(a.tdn),
      me: round(a.me),
      nel: round(a.nel),
      nem: round(a.nem),
      neg: round(a.neg),
      ca: round(a.ca),
      p: round(a.p),
      custom: true,
      warning: "Own wanda: " + result.lines.map((l) => `${l.feed.name} ${l.asFedPct.toFixed(1)}%`).join(", "),
    };
    store.update((d) => ({
      ...d,
      customFeeds: [...d.customFeeds, feed],
      prices: { ...d.prices, [id]: round(result.costPerKgAsFed) },
    }));
    return id;
  };

  const c = CATEGORIES.find((x) => x.id === category)!;
  const male = category === "buck" || category === "fattening";

  return (
    <div className="stack">
      <section className="card no-print">
        <h2>
          <span className="step">1</span> {mode === "wanda" ? "Wanda for which goats?" : "Which goats?"}
        </h2>
        <div className="cats">
          {CATEGORIES.map((x) => (
            <button key={x.id} className={"cat" + (x.id === category ? " active" : "")} onClick={() => pickCategory(x.id)}>
              <strong>{x.label}</strong>
              <small>{x.hint}</small>
            </button>
          ))}
        </div>
      </section>

      <section className="card no-print">
        <h2>
          <span className="step">2</span> {mode === "wanda" ? "Batch size" : `${c.label}: details`}
        </h2>
        {mode === "wanda" ? (
          <div className="grid">
            <Num label="Batch to mix (kg)" value={batchKg} onChange={setBatchKg} />
            <p className="muted span2">
              Wanda target for {c.label.toLowerCase()}: protein {targets.cp}%, energy {targets.me} Mcal ME/kg DM. Ration safety
              limits are doubled inside a wanda, because wanda is roughly half of the final TMR. Save the result as an
              ingredient, then use it in Make TMR.
            </p>
          </div>
        ) : (
          <div className="grid">
            <Num label="Body weight (kg)" value={animal.weight} onChange={(v) => set("weight", v)} />
            <Num label="Number of animals" value={animals} onChange={setAnimals} />
            {mode === "check" ? (
              <p className="muted span2">
                Type the kg of your whole batch below. The app shows how many kg of this mix to give each animal per day, and
                how many days the batch lasts for this number of animals.
              </p>
            ) : (
              <Num label="Days to mix for" value={days} onChange={setDays} />
            )}
            {category === "pregnant" && (
              <>
                <label>
                  Stage
                  <select value={animal.pregnancyStage} onChange={(e) => set("pregnancyStage", e.target.value as "early" | "late")}>
                    <option value="early">Early (first 15 weeks)</option>
                    <option value="late">Late (last 6 weeks)</option>
                  </select>
                </label>
                <label>
                  Kids expected
                  <select value={animal.fetuses} onChange={(e) => set("fetuses", Number(e.target.value))}>
                    <option value={1}>Single</option>
                    <option value={2}>Twins</option>
                    <option value={3}>Triplets</option>
                  </select>
                </label>
              </>
            )}
            {category === "lactating" && (
              <>
                <Num label="Milk per day (kg)" value={animal.milkKg} step={0.1} onChange={(v) => set("milkKg", v)} />
                <Num label="Milk fat (%)" value={animal.milkFat} step={0.1} onChange={(v) => set("milkFat", v)} />
              </>
            )}
            {category === "buck" && (
              <label className="check">
                <input type="checkbox" checked={animal.breedingSeason} onChange={(e) => set("breedingSeason", e.target.checked)} />
                Breeding season (more energy and protein)
              </label>
            )}
            {(category === "kids" || category === "fattening") && (
              <>
                <Num
                  label="Daily gain target (g/day)"
                  value={planned != null ? Math.round(planned) : animal.adg}
                  disabled={planned != null}
                  onChange={(v) => set("adg", v)}
                />
                {effectiveAnimal.adg <= 0 && (
                  <p className="warn span2">
                    Daily gain is 0, so protein and energy need is only for maintenance (no weight gain). Type a daily gain, or
                    in the Eid planner a target weight above today&apos;s weight.
                  </p>
                )}
                {category === "fattening" && (
                  <div className="planner span2">
                    <strong>Eid planner</strong> (optional): fill both to work out the daily gain.
                    <div className="grid">
                      <Num label="Target weight at Eid (kg)" value={animal.targetWeight ?? 0} onChange={(v) => set("targetWeight", v || undefined)} />
                      <Num label="Days to Eid" value={animal.daysToEid ?? 0} onChange={(v) => set("daysToEid", v || undefined)} />
                    </div>
                    {planned != null && (
                      <p className={planned > 250 ? "warn" : "muted"}>
                        Needed gain: {Math.round(planned)} g/day.
                        {planned > 250 && " Above 250 g/day is hard for most goats; give more days or a lower target."}
                      </p>
                    )}
                  </div>
                )}
              </>
            )}
            {male && <p className="muted span2">Males: Ca:P kept at least 2:1. Add ammonium chloride (0.5%) to help prevent urinary stones.</p>}
          </div>
        )}
        <TargetsEditor mode={mode} base={baseTargets} override={override} onChange={(o) => { setOverride(o); setResult(null);
    setBalanced(null); }} />
      </section>

      <section className="card no-print">
        <h2>
          <span className="step">3</span>{" "}
          {mode === "check" ? "What did you mix, and how many kg?" : "What do you have, and at what rate?"}
        </h2>
        <IngredientPicker
          feeds={available}
          selected={selected}
          prices={store.data.prices}
          amounts={mode === "check"}
          onChange={(s) => {
            setSelected(s);
            setResult(null);
    setBalanced(null);
          }}
        />
        <button className="primary big" disabled={selected.length === 0} onClick={run}>
          {mode === "wanda" ? "Make wanda" : mode === "check" ? "Check my mix" : "Make TMR"}
        </button>
      </section>

      {result && (
        <ResultView
          id="result"
          mode={mode}
          category={c.label}
          animal={effectiveAnimal}
          targets={targets}
          result={result}
          animals={animals}
          days={days}
          batchKg={batchKg}
          onSave={saveFormula}
          onSaveIngredient={mode === "wanda" ? saveAsIngredient : undefined}
        />
      )}

      {mode === "check" && result?.ok && (
        <section className="card no-print">
          <h2>Make a balanced TMR from this mix</h2>
          <p className="muted">
            Keeps your ingredients and stays as close as possible to your amounts, changing only what is needed to meet the
            requirement for {c.label.toLowerCase()}. Tick extra ingredients above (with 0 kg) if you want the app to be able to
            use them too.
          </p>
          <button className="primary big" onClick={balance}>
            Balance my mix
          </button>
        </section>
      )}

      {balanced && result && (
        <ResultView
          id="balanced"
          mode="tmr"
          heading="Balanced TMR from your mix"
          title={`TMR from my mix - ${c.label} ${animal.weight} kg - ${new Date().toLocaleDateString("en-GB")}`}
          compare={result.lines.map((l) => ({ id: l.feed.id, name: l.feed.name, asFedPct: l.asFedPct }))}
          category={c.label}
          animal={effectiveAnimal}
          targets={targets}
          result={balanced}
          animals={animals}
          days={days}
          batchKg={batchKg}
          onSave={(name) => saveFormula(name, balanced, "tmr")}
        />
      )}
    </div>
  );
}

export function Num({
  label,
  value,
  onChange,
  step = 1,
  disabled,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  step?: number;
  disabled?: boolean;
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        inputMode="decimal"
        min={0}
        step={step}
        value={Number.isFinite(value) ? value : 0}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}

const round = (n: number) => Math.round(n * 100) / 100;
