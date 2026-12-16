"use client";
import { useState } from "react";
import type { Mode, AnimalInput, SolveResult, Targets } from "@/lib/types";

interface Props {
  id?: string;
  mode: Mode;
  category: string;
  animal: AnimalInput;
  targets: Targets;
  result: SolveResult;
  animals: number;
  days: number;
  batchKg: number;
  title?: string;
  /** Heading shown instead of the default one. */
  heading?: string;
  /** "Balance my mix": the farmer's own mix (% as fed by feed id) to show next to the new one. */
  compare?: { id: string; name: string; asFedPct: number }[];
  onSave?: (name: string) => void;
  onSaveIngredient?: (name: string) => string | undefined;
}

const f1 = (n: number) => n.toFixed(1);
const f2 = (n: number) => n.toFixed(2);
const rs = (n: number) => (n > 0 ? "Rs " + Math.round(n).toLocaleString("en-PK") : "Rs -");

export default function ResultView(p: Props) {
  const { result: r, targets: t, mode } = p;
  const defaultName =
    p.title ??
    `${mode === "wanda" ? "Wanda" : mode === "check" ? "My mix" : "TMR"} - ${p.category}${mode !== "wanda" ? ` ${p.animal.weight} kg` : ""} - ${new Date().toLocaleDateString("en-GB")}`;
  const [name, setName] = useState(defaultName);
  const [savedIng, setSavedIng] = useState(false);
  const [saved, setSaved] = useState(false);

  if (!r.ok) {
    return (
      <section id={p.id} className="card result">
        <h2>Could not make a ration</h2>
        <p className="warn">{r.error}</p>
      </section>
    );
  }

  const batchFactor = mode === "wanda" ? p.batchKg / 100 : p.animals * p.days;
  // "Check my mix": the farmer's own batch; kg in batch follow their total.
  const ownBatch = r.batchKg;
  const kgOf = (l: SolveResult["lines"][number]) =>
    ownBatch != null ? (l.asFedPct / 100) * ownBatch : mode === "wanda" ? l.asFedPct * batchFactor : l.asFedKg * batchFactor;
  const batchTotal = r.lines.reduce((a, l) => a + kgOf(l), 0);
  const lasts =
    r.batchDays != null
      ? `Lasts about ${r.batchDays >= 10 ? Math.round(r.batchDays) : f1(r.batchDays)} day(s) for ${p.animals} animal(s)`
      : "";
  const a = r.analysis;
  const caP = a.p > 0 ? a.ca / a.p : 0;

  const rows: { label: string; need: string; got: string; ok: boolean }[] = [
    { label: "Crude protein", need: `≥ ${f1(t.cp)}%`, got: `${f1(a.cp)}%`, ok: a.cp >= t.cp - 0.1 },
    { label: "Energy (ME)", need: `≥ ${f2(t.me)}`, got: `${f2(a.me)} Mcal/kg`, ok: a.me >= t.me - 0.02 },
    { label: "TDN", need: "-", got: `${f1(a.tdn)}%`, ok: true },
    { label: "Calcium", need: `≥ ${f2(t.ca)}%`, got: `${f2(a.ca)}%`, ok: a.ca >= t.ca - 0.01 },
    { label: "Phosphorus", need: `≥ ${f2(t.p)}%`, got: `${f2(a.p)}%`, ok: a.p >= t.p - 0.01 },
    { label: "Ca : P", need: `${f1(t.caPMin)} - ${f1(t.caPMax)}`, got: `${f1(caP)} : 1`, ok: caP >= t.caPMin - 0.05 && caP <= t.caPMax + 0.05 },
    ...(mode !== "wanda"
      ? [
          { label: "NDF fiber", need: `≥ ${f1(t.ndfMin)}%`, got: `${f1(a.ndf)}%`, ok: a.ndf >= t.ndfMin - 0.5 },
          { label: "Roughage", need: `≥ ${f1(t.forageMin)}%`, got: `${f1(a.forage)}%`, ok: a.forage >= t.forageMin - 0.5 },
        ]
      : []),
    { label: "Fat (EE)", need: `≤ ${f1(t.eeMax)}%`, got: `${f1(a.ee)}%`, ok: a.ee <= t.eeMax + 0.1 },
    { label: "Dry matter of mix", need: "-", got: `${f1(a.dm)}%`, ok: true },
  ];

  const warnings = r.lines.filter((l) => l.feed.warning && l.feed.group !== "wanda");
  const male = p.category.includes("buck") || p.category.includes("fattening");

  const whatsapp = () => {
    const head =
      mode === "wanda"
        ? `*${name}*\nBatch ${Math.round(p.batchKg)} kg (as fed)`
        : ownBatch != null
          ? `*${name}*\nBatch ${f1(ownBatch)} kg (as fed). ${lasts}, ${p.animal.weight} kg each`
          : `*${name}*\n${p.animals} animals × ${p.days} day(s), ${p.animal.weight} kg each`;
    const body = r.lines
      .map((l) => `• ${l.feed.name}: ${f1(l.asFedPct)}% = ${f2(kgOf(l))} kg${mode !== "wanda" ? ` (${f2(l.asFedKg)} kg/animal/day)` : ""}`)
      .join("\n");
    const tail = `\nCP ${f1(a.cp)}% · ME ${f2(a.me)} Mcal/kg DM · DM ${f1(a.dm)}%\nCost ${rs(r.costPerKgAsFed)}/kg${mode !== "wanda" ? ` · ${rs(r.costPerAnimalDay)}/animal/day` : ""}`;
    window.open("https://wa.me/?text=" + encodeURIComponent(`${head}\n\n${body}\n${tail}`), "_blank", "noopener");
  };

  return (
    <section id={p.id} className="card result printable">
      <div className="print-only print-head">
        <h1>{name}</h1>
        <p>Goat TMR Calculator · {new Date().toLocaleString("en-GB")}</p>
      </div>
      <h2 className="no-print">
        {p.heading ?? (mode === "check" ? "Your mix: what is in it" : `Result: ${mode === "wanda" ? "wanda formula" : "TMR formula"}`)}
      </h2>
      {p.compare && (
        <p className="muted">
          Same ingredients as your mix, changed as little as possible to meet the requirement. Kg in batch are for the same
          batch size as yours.
        </p>
      )}

      {r.shortfalls.length > 0 ? (
        <div className="alert">
          {mode === "check" ? (
            <strong>Your mix does not match the requirement on these points:</strong>
          ) : (
            <><strong>Requirement not fully met with these ingredients.</strong> This is the closest mix.</>
          )}
          <ul>
            {r.shortfalls.map((s) => (
              <li key={s.key}>
                <b>{s.label}</b>: need {s.unit === ": 1" ? f1(s.need) : f2(s.need)}
                {s.unit}, got {s.unit === ": 1" ? f1(s.got) : f2(s.got)}
                {s.unit}. {s.advice}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="ok">✓ {mode === "check" ? "Your mix meets all requirements for this category." : p.compare ? "All requirements met with the smallest change to your mix." : "All requirements met at the lowest cost for your rates."}</div>
      )}

      <div className="tiles">
        <div><small>Cost per kg (as fed)</small><b>{rs(r.costPerKgAsFed)}</b></div>
        {mode !== "wanda" ? (
          <>
            <div><small>Cost per animal per day</small><b>{rs(r.costPerAnimalDay)}</b></div>
            <div><small>Feed per animal per day</small><b>{f2(r.lines.reduce((s, l) => s + l.asFedKg, 0))} kg</b><small>{f2(t.dmiKg)} kg dry matter</small></div>
            {ownBatch != null ? (
              <div><small>Your batch</small><b>{f1(batchTotal)} kg</b><small>{lasts}</small></div>
            ) : (
              <div><small>Total to mix ({p.animals} × {p.days} d)</small><b>{f1(batchTotal)} kg</b><small>{rs(batchTotal * r.costPerKgAsFed)}</small></div>
            )}
          </>
        ) : (
          <div><small>Batch</small><b>{f1(batchTotal)} kg</b><small>{rs(batchTotal * r.costPerKgAsFed)}</small></div>
        )}
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Ingredient</th>
              {p.compare && <th>Your mix %</th>}
              <th>% as fed</th>
              <th>% DM</th>
              {mode !== "wanda" && <th>kg/animal/day</th>}
              <th>kg in batch</th>
              <th>Rs/kg</th>
            </tr>
          </thead>
          <tbody>
            {r.lines.map((l) => (
              <tr key={l.feed.id}>
                <td>{l.feed.name}</td>
                {p.compare && <td>{f1(p.compare.find((c) => c.id === l.feed.id)?.asFedPct ?? 0)}</td>}
                <td><b>{f1(l.asFedPct)}</b>{p.compare && <Change from={p.compare.find((c) => c.id === l.feed.id)?.asFedPct ?? 0} to={l.asFedPct} />}</td>
                <td>{f1(l.dmPct)}</td>
                {mode !== "wanda" && <td>{f2(l.asFedKg)}</td>}
                <td>{f2(kgOf(l))}</td>
                <td>{l.price}</td>
              </tr>
            ))}
            {p.compare
              ?.filter((c) => c.asFedPct > 0 && !r.lines.some((l) => l.feed.id === c.id))
              .map((c) => (
                <tr key={c.id} className="dropped">
                  <td>{c.name}</td>
                  <td>{f1(c.asFedPct)}</td>
                  <td><b>0</b> <small className="muted">removed</small></td>
                  <td>0</td>
                  {mode !== "wanda" && <td>0</td>}
                  <td>0</td>
                  <td />
                </tr>
              ))}
          </tbody>
          <tfoot>
            <tr>
              <td>Total</td>
              {p.compare && <td>100</td>}
              <td>100</td>
              <td>100</td>
              {mode !== "wanda" && <td>{f2(r.lines.reduce((s, l) => s + l.asFedKg, 0))}</td>}
              <td>{f2(batchTotal)}</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>

      <h3>Report card (dry matter basis)</h3>
      <div className="table-wrap">
        <table className="report">
          <thead>
            <tr><th>Nutrient</th><th>Required</th><th>In ration</th><th /></tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label} className={row.ok ? "" : "bad"}>
                <td>{row.label}</td><td>{row.need}</td><td>{row.got}</td><td>{row.ok ? "✓" : "✗"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {mode !== "wanda" && t.meDaily != null && (
        <p className="muted small">Daily need per animal: {t.meDaily} Mcal ME, {t.cpDaily} g crude protein, {t.dmiKg} kg dry matter.</p>
      )}

      {(warnings.length > 0 || male) && (
        <ul className="notes">
          {warnings.map((l) => <li key={l.feed.id}>⚠ {l.feed.name}: {l.feed.warning}</li>)}
          {male && <li>Males: add ammonium chloride at about 0.5% of the ration to help prevent urinary stones, and give plenty of clean water.</li>}
          <li>Change to a new ration slowly over 7 to 10 days.</li>
        </ul>
      )}

      <div className="actions no-print">
        <input value={name} onChange={(e) => setName(e.target.value)} aria-label="Formula name" />
        {p.onSave && (
          <button className="primary" disabled={saved} onClick={() => { p.onSave!(name); setSaved(true); }}>
            {saved ? "Saved" : "Save formula"}
          </button>
        )}
        {p.onSaveIngredient && (
          <button className="primary" disabled={savedIng} onClick={() => { p.onSaveIngredient!(name); setSavedIng(true); }}>
            {savedIng ? "Saved as ingredient ✓" : "Save as ingredient for TMR"}
          </button>
        )}
        <button onClick={() => window.print()}>Print / PDF</button>
        <button className="wa" onClick={whatsapp}>Share on WhatsApp</button>
      </div>
    </section>
  );
}

function Change({ from, to }: { from: number; to: number }) {
  const d = to - from;
  if (Math.abs(d) < 0.5) return null;
  return <small className={d > 0 ? "up" : "down"}> {d > 0 ? "▲" : "▼"} {Math.abs(d).toFixed(1)}</small>;
}
