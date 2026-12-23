"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { DEFAULT_FEEDS } from "./feeds";
import type { Mode, AnimalInput, Feed, Selection, SolveResult, Targets } from "./types";

export interface SavedFormula {
  id: string;
  name: string;
  date: string;
  mode: Mode;
  animal: AnimalInput;
  targets: Targets;
  selections: Selection[];
  animals: number;
  days: number;
  result: SolveResult;
}

export interface AppData {
  overrides: Record<string, Partial<Feed>>;
  customFeeds: Feed[];
  prices: Record<string, number>;
  history: SavedFormula[];
}

const KEY = "goat-tmr:v1";
const EMPTY: AppData = { overrides: {}, customFeeds: [], prices: {}, history: [] };

/** What is stored now, or null when nothing readable is there. */
function load(): AppData | null {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEY);
    return raw ? { ...EMPTY, ...JSON.parse(raw) } : null;
  } catch {
    // keep unreadable data aside, so the next save does not wipe it
    try {
      if (raw) window.localStorage.setItem(KEY + ":unreadable", raw);
    } catch {
      /* storage blocked */
    }
    return null;
  }
}

function save(d: AppData): boolean {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(d));
    return true;
  } catch {
    return false; // storage full or blocked: keep working in memory
  }
}

/**
 * All app data lives in this browser for now. The shape is kept simple so a
 * database (with login) can replace it later without changing the screens.
 */
export function useAppData() {
  const [data, setData] = useState<AppData>(EMPTY);
  const [ready, setReady] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const current = useRef<AppData>(EMPTY);
  const unsaved = useRef(false);

  useEffect(() => {
    const refresh = () => {
      current.current = load() ?? EMPTY;
      setData(current.current);
    };
    refresh();
    setReady(true);
    // another tab of the app saved something
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY && !unsaved.current) refresh();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const update = useCallback((fn: (d: AppData) => AppData) => {
    // Start from what is stored, not from this tab's copy: a tab left open
    // must not overwrite ingredients added in another tab.
    const base = unsaved.current ? current.current : (load() ?? current.current);
    const next = fn(base);
    current.current = next;
    unsaved.current = !save(next);
    setData(next);
    setSaveFailed(unsaved.current);
  }, []);

  return { data, update, ready, saveFailed };
}

const plain = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

/** Search by name, or by another spelling of it. */
export function matchesFeed(f: Feed, query: string): boolean {
  const q = plain(query);
  return [f.name, ...(f.aliases ?? [])].some((n) => plain(n).includes(q));
}

export function mergedFeeds(d: AppData): Feed[] {
  const own = new Set(d.customFeeds.map((f) => plain(f.name)));
  const base = DEFAULT_FEEDS
    // Farmers added these themselves before they were built in: their own copy wins.
    .filter((f) => !f.aliases || ![f.name, ...f.aliases].some((n) => own.has(plain(n))))
    .map((f) => (d.overrides[f.id] ? { ...f, ...d.overrides[f.id] } : f));
  return [...base, ...d.customFeeds];
}

export const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
export type Store = ReturnType<typeof useAppData>;
