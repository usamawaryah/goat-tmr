"use client";
import { useState } from "react";
import { DEFAULT_FEEDS, GROUP_LABELS, GROUP_ORDER } from "@/lib/feeds";
import { matchesFeed, newId, type Store } from "@/lib/storage";
import type { Feed, FeedGroup } from "@/lib/types";

const COLS: { k: keyof Feed; label: string }[] = [
  { k: "dm", label: "DM %" },
  { k: "cp", label: "CP" },
  { k: "ee", label: "Fat" },
  { k: "cf", label: "CF" },
  { k: "ndf", label: "NDF" },
  { k: "adf", label: "ADF" },
  { k: "ash", label: "Ash" },
  { k: "tdn", label: "TDN" },
  { k: "me", label: "ME" },
  { k: "ca", label: "Ca" },
  { k: "p", label: "P" },
  { k: "maxPct", label: "Max %" },
];

const blank = (): Feed => ({
  id: "custom-" + newId(),
  name: "",
  group: "byproduct",
  dm: 90,
  cp: 0,
  ee: 0,
  cf: 0,
  ndf: 0,
  adf: 0,
  ash: 0,
  tdn: 0,
  me: 0,
  nel: 0,
  nem: 0,
  neg: 0,
  ca: 0,
  p: 0,
  custom: true,
});

export default function Library({ feeds, store }: { feeds: Feed[]; store: Store }) {
  const [q, setQ] = useState("");
  const [group, setGroup] = useState<FeedGroup | "all">("all");
  const [edit, setEdit] = useState<Feed | null>(null);
  const defaults = new Map(DEFAULT_FEEDS.map((f) => [f.id, f]));

  const list = feeds.filter(
    (f) => (group === "all" || f.group === group) && matchesFeed(f, q),
  );

  const saveEdit = () => {
    if (!edit || !edit.name.trim()) return;
    const f = { ...edit, me: edit.me || +(edit.tdn * 0.04409 * 0.82).toFixed(2) };
    store.update((d) => {
      if (f.custom) {
        const exists = d.customFeeds.some((c) => c.id === f.id);
        return { ...d, customFeeds: exists ? d.customFeeds.map((c) => (c.id === f.id ? f : c)) : [...d.customFeeds, f] };
      }
      const base = defaults.get(f.id)!;
      const diff: Partial<Feed> = {};
      (Object.keys(f) as (keyof Feed)[]).forEach((k) => {
        if (f[k] !== base[k]) (diff as Record<string, unknown>)[k] = f[k];
      });
      return { ...d, overrides: { ...d.overrides, [f.id]: diff } };
    });
    setEdit(null);
  };

  const remove = (f: Feed) =>
    store.update((d) =>
      f.custom
        ? { ...d, customFeeds: d.customFeeds.filter((c) => c.id !== f.id) }
        : { ...d, overrides: Object.fromEntries(Object.entries(d.overrides).filter(([k]) => k !== f.id)) },
    );

  return (
    <div className="stack">
      <section className="card">
        <h2>Ingredient library</h2>
        <p className="muted">
          Values are on dry matter basis (except DM %). From Dr Umair&apos;s sheet, with obvious errors corrected (marked
          <span className="badge">fixed</span>). Edit any value to match your own lab report.
          Ingredients you add and values you change are saved <b>only in this browser on this device</b>: they do not show in
          another browser or on your phone.
        </p>
        <div className="row">
          <input className="search" type="search" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
          <select value={group} onChange={(e) => setGroup(e.target.value as FeedGroup | "all")}>
            <option value="all">All groups</option>
            {GROUP_ORDER.map((g) => <option key={g} value={g}>{GROUP_LABELS[g]}</option>)}
          </select>
          <button className="primary" onClick={() => setEdit(blank())}>+ Add ingredient</button>
        </div>

        {edit && (
          <div className="editor">
            <h3>{edit.name ? `Edit ${edit.name}` : "New ingredient"}</h3>
            <div className="grid">
              <label>Name<input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></label>
              <label>
                Group
                <select value={edit.group} onChange={(e) => setEdit({ ...edit, group: e.target.value as FeedGroup })}>
                  {GROUP_ORDER.map((g) => <option key={g} value={g}>{GROUP_LABELS[g]}</option>)}
                </select>
              </label>
              {COLS.map((c) => (
                <label key={c.k}>
                  {c.label}
                  <input type="number" step="0.01" value={(edit[c.k] as number | undefined) ?? ""}
                    onChange={(e) => setEdit({ ...edit, [c.k]: e.target.value === "" ? undefined : Number(e.target.value) })} />
                </label>
              ))}
            </div>
            <p className="muted small">If ME is 0, it is worked out from TDN.</p>
            <div className="row">
              <button className="primary" onClick={saveEdit}>Save</button>
              <button className="ghost" onClick={() => setEdit(null)}>Cancel</button>
            </div>
          </div>
        )}

        <div className="table-wrap">
          <table className="lib">
            <thead>
              <tr>
                <th>Ingredient</th>
                {COLS.map((c) => <th key={c.k}>{c.label}</th>)}
                <th />
              </tr>
            </thead>
            <tbody>
              {list.map((f) => (
                <tr key={f.id}>
                  <td>
                    {f.name}
                    {f.corrected && <span className="badge">fixed</span>}
                    {store.data.overrides[f.id] && <span className="badge edited">edited</span>}
                    {f.custom && <span className="badge mine">mine</span>}
                    {f.warning && <span title={f.warning}> ⚠</span>}
                  </td>
                  {COLS.map((c) => <td key={c.k}>{(f[c.k] as number | undefined) ?? ""}</td>)}
                  <td className="nowrap">
                    <button className="ghost" onClick={() => setEdit({ ...f })}>Edit</button>
                    {(f.custom || store.data.overrides[f.id]) && (
                      <button className="ghost" onClick={() => remove(f)}>{f.custom ? "Delete" : "Reset"}</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
