"use client";

import { useState } from "react";
import { dayOf, formatDate, formatMoney } from "@/lib/hisab";

export type ChartDay = { date: string; goods: number; received: number };

const SERIES = [
  { key: "goods", label: "Maal + kachra", colour: "bg-series-1" },
  { key: "received", label: "Wasooli", colour: "bg-series-2" },
] as const;

/** Smallest 1, 2 or 5 x 10^n that fits the value. */
function niceMax(value: number) {
  const unit = 10 ** Math.floor(Math.log10(Math.max(value, 1)));
  return ([1, 2, 5, 10].find((m) => m * unit >= value) ?? 10) * unit;
}
const tick = (x: number, max: number) =>
  max >= 10000 ? x.toLocaleString("en-US", { notation: "compact", maximumFractionDigits: 1 }) : formatMoney(x);

/** Goods against money received for each day, on one scale. */
export function WeekChart({ days }: { days: ChartDay[] }) {
  const [active, setActive] = useState<number | null>(null);
  const max = niceMax(Math.max(...days.flatMap((d) => [d.goods, d.received])));
  const shown = active === null ? null : days[active];

  return (
    <div>
      <ul className="mb-3 flex gap-4 text-sm text-muted">
        {SERIES.map((s) => <li key={s.key} className="flex items-center gap-2"><span className={`size-3 rounded-sm ${s.colour}`} />{s.label}</li>)}
      </ul>
      <div className="flex gap-2">
        <div aria-hidden className="relative h-44 w-11 shrink-0 text-right text-xs text-muted tabular-nums">
          {[1, 0.5, 0].map((f) => <span key={f} className="absolute right-0 -translate-y-1/2" style={{ top: `${(1 - f) * 100}%` }}>{tick(max * f, max)}</span>)}
        </div>
        <div className="relative min-w-0 flex-1" onPointerLeave={() => setActive(null)}>
          {[0, 50, 100].map((t) => <div key={t} className="absolute inset-x-0 h-px bg-line" style={{ top: `calc(11rem * ${t / 100})` }} />)}
          <div className="relative grid grid-cols-7">
            {days.map((d, i) => (
              <button
                key={d.date}
                type="button"
                className={`rounded-md ${active === i ? "bg-text/5" : ""}`}
                aria-label={`${dayOf(d.date)[0]} ${formatDate(d.date)}: maal aur kachra ${formatMoney(d.goods)}, wasooli ${formatMoney(d.received)}`}
                onPointerEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                onClick={() => setActive(i)}
              >
                <span className="flex h-44 items-end justify-center gap-0.5">
                  {SERIES.map((s) => (
                    <span key={s.key} className={`w-[30%] max-w-6 rounded-t ${s.colour}`} style={{ height: `${(Math.max(d[s.key], 0) / max) * 100}%` }} />
                  ))}
                </span>
                <span className="block truncate pt-1 text-[0.65rem] text-muted sm:text-xs">{dayOf(d.date)[0]}</span>
              </button>
            ))}
          </div>
          {shown && active !== null && (
            <div
              aria-hidden
              className="pointer-events-none absolute top-0 z-10 rounded-lg border border-line bg-card p-2 text-sm whitespace-nowrap shadow-lg"
              style={active < 4 ? { left: `${((active + 1) / 7) * 100}%` } : { right: `${((7 - active) / 7) * 100}%` }}
            >
              <p className="text-muted">{dayOf(shown.date)[0]} · {formatDate(shown.date)}</p>
              {SERIES.map((s) => (
                <p key={s.key} className="flex items-center gap-2"><span className={`h-0.5 w-3 ${s.colour}`} /><b>{formatMoney(shown[s.key])}</b> <span className="text-muted">{s.label}</span></p>
              ))}
            </div>
          )}
        </div>
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer py-2 font-semibold text-link">Raqam dekhein</summary>
        <table className="w-full tabular-nums">
          <thead className="text-muted"><tr><th className="py-1 text-left">Din</th><th className="text-right">Maal + kachra</th><th className="text-right">Wasooli</th></tr></thead>
          <tbody>
            {days.map((d) => <tr key={d.date} className="border-t border-line"><td className="py-1.5">{dayOf(d.date)[0]} · {formatDate(d.date)}</td><td className="text-right">{formatMoney(d.goods)}</td><td className="text-right">{formatMoney(d.received)}</td></tr>)}
          </tbody>
        </table>
      </details>
    </div>
  );
}
