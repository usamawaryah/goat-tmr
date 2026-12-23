"use client";
import { useMemo, useState } from "react";
import { GROUP_LABELS, GROUP_ORDER } from "@/lib/feeds";
import { matchesFeed } from "@/lib/storage";
import type { Feed, Selection } from "@/lib/types";

interface Props {
  feeds: Feed[];
  selected: Selection[];
  prices: Record<string, number>;
  onChange: (s: Selection[]) => void;
  /** "Check my mix": ask for kg mixed instead of min/max limits. */
  amounts?: boolean;
}

export default function IngredientPicker({ feeds, selected, prices, onChange, amounts }: Props) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const byId = useMemo(() => new Map(feeds.map((f) => [f.id, f])), [feeds]);
  const chosen = new Set(selected.map((s) => s.feedId));

  const toggle = (f: Feed) => {
    if (chosen.has(f.id)) onChange(selected.filter((s) => s.feedId !== f.id));
    else onChange([...selected, { feedId: f.id, price: prices[f.id] ?? 0 }]);
  };
  const patch = (id: string, p: Partial<Selection>) =>
    onChange(selected.map((s) => (s.feedId === id ? { ...s, ...p } : s)));

  const query = q.trim();
  const groups = GROUP_ORDER.map((g) => ({
    g,
    items: feeds.filter((f) => f.group === g && (!query || matchesFeed(f, query))),
  })).filter((x) => x.items.length > 0);

  return (
    <div className="picker">
      {selected.length > 0 && (
        <div className={"chosen" + (amounts ? " amounts" : "")}>
          <div className="chosen-head">
            <span>Selected ({selected.length})</span>
            {amounts ? (
              <>
                <span>kg mixed</span>
                <span>Rate Rs/kg</span>
              </>
            ) : (
              <>
                <span>Rate Rs/kg</span>
                <span title="Optional limits, % of ration dry matter">Min %</span>
                <span>Max %</span>
              </>
            )}
            <span />
          </div>
          {selected.map((s) => {
            const f = byId.get(s.feedId);
            if (!f) return null;
            return (
              <div key={s.feedId} className="chosen-row">
                <span className="nm">
                  {f.name}
                  {f.warning && f.group !== "wanda" && <em className="warn"> ⚠ {f.warning}</em>}
                  {f.maxPct != null && <small className="muted"> (safety max {f.maxPct}%)</small>}
                  {!(Number(f.dm) > 0) && <em className="warn"> ⚠ DM % missing: fill it in the Ingredients tab</em>}
                </span>
                {amounts && (
                  <input type="number" inputMode="decimal" min={0} aria-label={`kg of ${f.name} mixed`} value={s.kg ?? ""}
                    placeholder="kg" onChange={(e) => patch(s.feedId, { kg: e.target.value === "" ? undefined : Number(e.target.value) })} />
                )}
                <input type="number" inputMode="decimal" min={0} aria-label={`Rate for ${f.name}`} value={s.price}
                  onChange={(e) => patch(s.feedId, { price: Number(e.target.value) })} />
                {!amounts && <>
                <input type="number" inputMode="decimal" min={0} max={100} aria-label={`Minimum for ${f.name}`} value={s.minPct ?? ""}
                  placeholder="-" onChange={(e) => patch(s.feedId, { minPct: e.target.value === "" ? undefined : Number(e.target.value) })} />
                <input type="number" inputMode="decimal" min={0} max={100} aria-label={`Maximum for ${f.name}`} value={s.maxPct ?? ""}
                  placeholder="-" onChange={(e) => patch(s.feedId, { maxPct: e.target.value === "" ? undefined : Number(e.target.value) })} />
                </>}
                <button className="x" aria-label={`Remove ${f.name}`} onClick={() => toggle(f)}>×</button>
              </div>
            );
          })}
          {amounts && (
            <p className="small">
              <b>Total mixed: {selected.reduce((a, s) => a + (s.kg ?? 0), 0).toLocaleString("en-PK", { maximumFractionDigits: 2 })} kg</b>{" "}
              <span className="muted">(as fed: fresh weight for green fodder)</span>
            </p>
          )}
          <p className="muted small">Rate is per kg as you buy it (fresh weight for green fodder). Leave 0 for your own fodder if you don&apos;t want it priced.</p>
        </div>
      )}
      <input className="search" type="search" placeholder="Search ingredients (e.g. maize, khal, berseem)" value={q}
        onChange={(e) => setQ(e.target.value)} />
      <div className="groups">
        {groups.map(({ g, items }) => {
          const isOpen = !!query || open === g;
          const n = items.filter((f) => chosen.has(f.id)).length;
          return (
            <div key={g} className="group">
              <button className="group-head" onClick={() => setOpen(isOpen && !query ? null : g)} aria-expanded={isOpen}>
                <span>{GROUP_LABELS[g]}</span>
                <span className="muted">{n > 0 ? `${n} selected · ` : ""}{items.length} {isOpen ? "▴" : "▾"}</span>
              </button>
              {isOpen && (
                <div className="group-items">
                  {items.map((f) => (
                    <label key={f.id} className={"item" + (chosen.has(f.id) ? " on" : "")}>
                      <input type="checkbox" checked={chosen.has(f.id)} onChange={() => toggle(f)} />
                      <span>
                        {f.name}
                        <small className="muted"> DM {f.dm}% · CP {f.cp}% · ME {f.me}</small>
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
