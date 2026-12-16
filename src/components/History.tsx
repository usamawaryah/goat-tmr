"use client";
import { useState } from "react";
import { CATEGORIES } from "@/lib/requirements";
import type { Store } from "@/lib/storage";
import type { Feed } from "@/lib/types";
import ResultView from "./ResultView";

export default function History({ store }: { store: Store; feeds: Feed[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const list = store.data.history;

  if (list.length === 0)
    return (
      <section className="card">
        <h2>Saved formulas</h2>
        <p className="muted">Nothing saved yet. Make a TMR or wanda and press &quot;Save formula&quot;.</p>
      </section>
    );

  return (
    <div className="stack">
      <section className="card no-print">
        <h2>Saved formulas</h2>
        <ul className="history">
          {list.map((h) => {
            const cat = CATEGORIES.find((c) => c.id === h.animal.category)?.label ?? "";
            return (
              <li key={h.id} className={open === h.id ? "open" : ""}>
                <button className="h-row" onClick={() => setOpen(open === h.id ? null : h.id)}>
                  <span>
                    <b>{h.name}</b>
                    <small className="muted">
                      {h.mode === "wanda" ? "Wanda" : h.mode === "check" ? "My mix" : "TMR"} · {cat} · {new Date(h.date).toLocaleString("en-GB")} · Rs{" "}
                      {Math.round(h.result.costPerKgAsFed)}/kg
                    </small>
                  </span>
                  <span>{open === h.id ? "▴" : "▾"}</span>
                </button>
                <button
                  className="ghost"
                  onClick={() => store.update((d) => ({ ...d, history: d.history.filter((x) => x.id !== h.id) }))}
                >
                  Delete
                </button>
              </li>
            );
          })}
        </ul>
      </section>
      {list
        .filter((h) => h.id === open)
        .map((h) => (
          <ResultView
            key={h.id}
            mode={h.mode}
            title={h.name}
            category={CATEGORIES.find((c) => c.id === h.animal.category)?.label ?? ""}
            animal={h.animal}
            targets={h.targets}
            result={h.result}
            animals={h.animals}
            days={h.days}
            batchKg={h.animals}
          />
        ))}
    </div>
  );
}
