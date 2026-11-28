"use client";
import { useCallback, useEffect, useState } from "react";
import { DEFAULT_FEEDS } from "./feeds";
import type { AnimalInput, Feed, Selection, SolveResult, Targets } from "./types";

export interface SavedFormula {
  id: string;
  name: string;
  date: string;
  mode: "tmr" | "wanda";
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

function load(): AppData {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return EMPTY;
    return { ...EMPTY, ...JSON.parse(raw) };
  } catch {
    return EMPTY;
  }
}

function save(d: AppData) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(d));
  } catch {
    /* storage full or blocked: keep working in memory */
  }
}

/**
 * All app data lives in this browser for now. The shape is kept simple so a
 * database (with login) can replace it later without changing the screens.
 */
export function useAppData() {
  const [data, setData] = useState<AppData>(EMPTY);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setData(load());
    setReady(true);
  }, []);
  const update = useCallback((fn: (d: AppData) => AppData) => {
    setData((prev) => {
      const next = fn(prev);
      save(next);
      return next;
    });
  }, []);
  return { data, update, ready };
}

export function mergedFeeds(d: AppData): Feed[] {
  const base = DEFAULT_FEEDS.map((f) => (d.overrides[f.id] ? { ...f, ...d.overrides[f.id] } : f));
  return [...base, ...d.customFeeds];
}

export const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
export type Store = ReturnType<typeof useAppData>;
