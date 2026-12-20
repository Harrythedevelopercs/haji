"use client";

import Image from "next/image";
import { useId, type ComponentProps, type KeyboardEvent, type ReactNode } from "react";
import { PAGE_ICONS, type PageIcon } from "./icons";
import { addDays, dayOf, formatDate, formatMoney, today } from "@/lib/hisab";

export const Ur = ({ children, className }: { children: ReactNode; className?: string }) => (
  <span lang="ur" dir="rtl" className={className}>{children}</span>
);

export function Field({ label, ur, options, ...input }: { label: string; ur: string; options?: string[] } & ComponentProps<"input">) {
  const id = useId();
  return (
    <label className="block text-sm text-muted">
      <span className="mb-1 flex justify-between gap-2">
        {label}
        <Ur>{ur}</Ur>
      </span>
      <input className="field text-text" list={options && id} {...input} />
      {options && <datalist id={id}>{options.map((o) => <option key={o} value={o} />)}</datalist>}
    </label>
  );
}

export function Message({ error, children }: { error?: boolean; children: ReactNode }) {
  return (
    <p role={error ? "alert" : "status"} className={`font-semibold ${error ? "text-owed" : "text-advance"}`}>
      {children}
    </p>
  );
}

export function Centered({ children }: { children: ReactNode }) {
  return <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-4 p-4">{children}</main>;
}

export function Title({ children, ur, icon }: { children: ReactNode; ur: string; icon: PageIcon }) {
  const Icon = PAGE_ICONS[icon];
  return (
    <h2 className="flex items-center gap-2 text-xl font-bold">
      <Icon aria-hidden className="size-6 shrink-0 text-link" />
      <span>{children} · <Ur>{ur}</Ur></span>
    </h2>
  );
}

export const Logo = ({ className = "h-12" }: { className?: string }) => (
  <Image src="/logo.jpg" alt="" width={220} height={178} loading="eager" className={`w-auto shrink-0 rounded-lg bg-white p-1 ${className}`} />
);

/** A client's balance: red when they owe us, green and marked "Advance" (never a minus) when we hold their money. */
export function Money({ value, plain }: { value: number; plain?: boolean }) {
  const colour = plain ? "" : value > 0 ? "font-semibold text-owed" : value < 0 ? "font-semibold text-advance" : "font-semibold";
  return (
    <span className={`tabular-nums ${colour}`}>
      {value < 0 && <><span className="text-xs font-normal max-sm:in-[td]:block">Advance</span>{" "}</>}
      {formatMoney(Math.abs(value))}
    </span>
  );
}

export function Choice<T extends string>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: { value: T; label: string; ur: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex gap-2">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={`min-h-11 flex-1 leading-tight cursor-pointer rounded-lg border px-2 font-semibold ${o.value === value ? "border-brand bg-brand text-white" : "border-line bg-card"}`}
        >
          {o.label} <Ur className="block text-xs font-normal">{o.ur}</Ur>
        </button>
      ))}
    </div>
  );
}

/** Day picker, or a week picker when a range is given. */
export function DateBar({ date, onChange, range, week }: {
  date: string;
  onChange: (d: string) => void;
  range?: { from: string; to: string };
  /** Shown next to a single day so it is clear which closing it falls in. */
  week?: { from: string; to: string };
}) {
  const step = range ? 7 : 1;
  const [name, ur] = dayOf(date);
  const now = today();
  const isNow = range ? now >= range.from && now <= range.to : date === now;
  return (
    <div className="card flex flex-wrap items-center gap-2 p-2 print:hidden">
      <button className="btn-outline" aria-label={range ? "Pichla hafta" : "Pichla din"} onClick={() => onChange(addDays(date, -step))}>◀</button>
      <div className="min-w-0 flex-1 text-center">
        {range ? (
          <span className="font-bold tabular-nums">{formatDate(range.from)} <span className="font-normal text-muted">se</span> {formatDate(range.to)}</span>
        ) : (
          <>
            <span className="block font-bold">{isNow && "Aaj · "}{name} · <Ur>{ur}</Ur></span>
            <input type="date" aria-label="Tareekh" className="cursor-pointer bg-transparent text-center text-muted" value={date} onChange={(e) => e.target.value && onChange(e.target.value)} />
            {week && <span className="block text-sm text-muted tabular-nums">Hafta: {formatDate(week.from)} se {formatDate(week.to)}</span>}
          </>
        )}
      </div>
      <button className="btn-outline" aria-label={range ? "Agla hafta" : "Agla din"} onClick={() => onChange(addDays(date, step))}>▶</button>
      {!range && date > now && <p role="status" className="w-full text-center font-semibold text-owed">Dhyan dein: ye aage ki tareekh hai.</p>}
      {!isNow && <button className="btn w-full" onClick={() => onChange(now)}>{range ? "Is hafte par wapas" : "Aaj par wapas"}</button>}
    </div>
  );
}

/** True with a mouse. On phones, focusing a box would pop up the keyboard. */
export const hasMouse = () => window.matchMedia("(pointer: fine)").matches;

/**
 * Entry without the mouse: Enter or an arrow at the edge of the text changes box, Enter in the
 * last box saves, and the numpad types digits even with Num Lock off.
 */
export function formKeys(e: KeyboardEvent<HTMLFormElement>) {
  const box = e.target;
  if (!(box instanceof HTMLInputElement)) return;
  const digit = /^Numpad(\d|Decimal)$/.exec(e.code)?.[1].replace("Decimal", ".");
  if (digit && box.inputMode === "decimal" && e.key !== digit && e.key !== "Enter") {
    e.preventDefault();
    box.setRangeText(digit, box.selectionStart ?? 0, box.selectionEnd ?? 0, "end");
    box.dispatchEvent(new Event("input", { bubbles: true }));
    return;
  }
  let step = 0;
  if (e.key === "Enter") step = 1;
  else if (box.type !== "date" && box.selectionStart === box.selectionEnd) {
    if (e.key === "ArrowRight" && box.selectionEnd === box.value.length) step = 1;
    if (e.key === "ArrowLeft" && box.selectionStart === 0) step = -1;
  }
  if (!step || e.altKey) return;
  const boxes = [...e.currentTarget.querySelectorAll("input")];
  const next = boxes[boxes.indexOf(box) + step];
  if (!next) return;
  e.preventDefault();
  next.focus();
  if (next.type !== "date") next.select();
}
