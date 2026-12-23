"use client";
import { useMemo, useState } from "react";
import { mergedFeeds, useAppData } from "@/lib/storage";
import Formulator from "./Formulator";
import Library from "./Library";
import History from "./History";

type Tab = "tmr" | "check" | "wanda" | "library" | "saved";

const TABS: { id: Tab; label: string }[] = [
  { id: "tmr", label: "Make TMR" },
  { id: "check", label: "Check My Mix" },
  { id: "wanda", label: "Make Wanda" },
  { id: "library", label: "Ingredients" },
  { id: "saved", label: "Saved" },
];

export default function App() {
  const store = useAppData();
  const [tab, setTab] = useState<Tab>("tmr");
  const feeds = useMemo(() => mergedFeeds(store.data), [store.data]);

  return (
    <div className="app">
      <header className="top no-print">
        <div className="brand">
          <span className="logo" aria-hidden>🐐</span>
          <div>
            <h1>Goat TMR Calculator</h1>
            <p>Least-cost ration on NRC 2007 requirements</p>
          </div>
        </div>
        <nav className="tabs">
          {TABS.map((t) => (
            <button key={t.id} className={tab === t.id ? "active" : ""} onClick={() => setTab(t.id)}>
              {t.label}
              {t.id === "saved" && store.data.history.length > 0 ? ` (${store.data.history.length})` : ""}
            </button>
          ))}
        </nav>
      </header>
      <main>
        {store.saveFailed && (
          <p className="warn" role="alert">
            This browser could not save your changes. They will be lost when you close the page. Check that you are not in a
            private window and that the browser storage is not full.
          </p>
        )}
        {!store.ready ? null : tab === "tmr" || tab === "wanda" || tab === "check" ? (
          <Formulator key={tab} mode={tab} feeds={feeds} store={store} onSaved={() => setTab("saved")} />
        ) : tab === "library" ? (
          <Library feeds={feeds} store={store} />
        ) : (
          <History store={store} feeds={feeds} />
        )}
      </main>
      <footer className="no-print">
        Feed values: Dr Umair feed library (corrected). Requirements: simplified from NRC (2007). Always check rations with
        your vet or nutritionist.
      </footer>
    </div>
  );
}
