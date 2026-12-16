"use client";
import type { Targets } from "@/lib/types";

const FIELDS: { k: keyof Targets; label: string; step: number; tmrOnly?: boolean }[] = [
  { k: "dmiKg", label: "Dry matter intake (kg/day per animal)", step: 0.01, tmrOnly: true },
  { k: "cp", label: "Crude protein, min (% DM)", step: 0.1 },
  { k: "me", label: "Energy ME, min (Mcal/kg DM)", step: 0.01 },
  { k: "ca", label: "Calcium, min (% DM)", step: 0.01 },
  { k: "p", label: "Phosphorus, min (% DM)", step: 0.01 },
  { k: "caPMin", label: "Ca:P ratio, min", step: 0.1 },
  { k: "ndfMin", label: "NDF fiber, min (% DM)", step: 1, tmrOnly: true },
  { k: "forageMin", label: "Roughage, min (% DM)", step: 1, tmrOnly: true },
  { k: "eeMax", label: "Fat, max (% DM)", step: 0.5 },
];

export default function TargetsEditor({
  mode,
  base,
  override,
  onChange,
}: {
  mode: "tmr" | "wanda" | "check";
  base: Targets;
  override: Partial<Targets>;
  onChange: (o: Partial<Targets>) => void;
}) {
  const t = { ...base, ...override };
  const changed = Object.keys(override).length > 0;
  return (
    <details className="targets">
      <summary>
        Requirement: {mode !== "wanda" && <>DMI {t.dmiKg} kg/day · </>}CP {t.cp}% · ME {t.me} Mcal/kg · Ca {t.ca}% · P {t.p}%
        {mode !== "wanda" && <> · roughage ≥ {t.forageMin}%</>}
        {changed && <em> (edited)</em>} <span className="link">Edit</span>
      </summary>
      <div className="grid">
        {FIELDS.filter((f) => mode !== "wanda" || !f.tmrOnly).map((f) => (
          <label key={f.k}>
            {f.label}
            <input
              type="number"
              step={f.step}
              min={0}
              value={Number(t[f.k])}
              onChange={(e) => onChange({ ...override, [f.k]: Number(e.target.value) })}
            />
          </label>
        ))}
      </div>
      {changed && (
        <button className="ghost" onClick={() => onChange({})}>
          Reset to NRC 2007 values
        </button>
      )}
    </details>
  );
}
