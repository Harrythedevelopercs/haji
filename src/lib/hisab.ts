// All ledger maths lives here. Pure functions, no database or React.

import type { Adjustment, Entry, Payment } from "./types";

export type Goods = { entry_date: string; weight: number; rate: number };
export type PartyLedger = {
  opening_balance: number;
  opening_date: string;
  entries: Goods[];
  payments: { payment_date: string; amount: number }[];
  adjustments: { adjustment_date: string; amount: number }[];
};

// Half away from zero, the same as Postgres round().
const roundAway = (x: number) => Math.sign(x) * Math.round(Math.abs(x));
export const toPaisa = (x: number) => roundAway(Number((x * 100).toPrecision(15)));

/** weight (3 decimals) x rate (2 decimals), in paisa. */
export function lineInPaisa(weight: number, rate: number) {
  const grams = roundAway(Number((weight * 1000).toPrecision(15)));
  return roundAway((grams * toPaisa(rate)) / 1000);
}

/** Matches entries.amount in the database. */
export const lineAmount = (weight: number, rate: number) => lineInPaisa(weight, rate) / 100;

/**
 * One party's account for from..to (both inclusive, YYYY-MM-DD).
 * previous + goods + adjustments - received = net
 */
export function statement(p: PartyLedger, from: string, to: string) {
  let previous = 0;
  let goods = 0;
  let adjustments = 0;
  let received = 0;

  // The opening balance is always brought forward, never shown as this period's activity.
  if (p.opening_date <= to) previous += toPaisa(p.opening_balance);
  for (const e of p.entries) {
    const amount = lineInPaisa(e.weight, e.rate);
    if (e.entry_date < from) previous += amount;
    else if (e.entry_date <= to) goods += amount;
  }
  for (const a of p.adjustments) {
    if (a.adjustment_date < from) previous += toPaisa(a.amount);
    else if (a.adjustment_date <= to) adjustments += toPaisa(a.amount);
  }
  for (const x of p.payments) {
    if (x.payment_date < from) previous -= toPaisa(x.amount);
    else if (x.payment_date <= to) received += toPaisa(x.amount);
  }

  return {
    previous: previous / 100,
    goods: goods / 100,
    adjustments: adjustments / 100,
    received: received / 100,
    net: (previous + goods + adjustments - received) / 100,
  };
}

/** Splits net balances into what parties owe us and advances we hold. */
export function totals(nets: number[]) {
  let receivable = 0;
  let advance = 0;
  for (const net of nets) {
    if (net > 0) receivable += toPaisa(net);
    else advance -= toPaisa(net);
  }
  return { receivable: receivable / 100, advance: advance / 100, net: (receivable - advance) / 100 };
}

/** Adds amounts in whole paisa, so decimals never drift. */
export const sumMoney = (amounts: number[]) => amounts.reduce((s, x) => s + toPaisa(x), 0) / 100;
/** Adds weights in whole grams. */
export const sumWeight = (weights: number[]) => weights.reduce((s, x) => s + Math.round(x * 1000), 0) / 1000;

/** Covers everything on the account, opening balance included, so a bill for it ends on the current balance. */
export function fullPeriod(p: PartyLedger, today: string) {
  const dates = [p.opening_date, today, ...p.entries.map((e) => e.entry_date), ...p.payments.map((x) => x.payment_date), ...p.adjustments.map((a) => a.adjustment_date)].sort();
  return { from: dates[0], to: dates[dates.length - 1] };
}

export function addDays(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** First and last day of the week containing date. weekStart: 0 = Sunday. */
export function weekOf(date: string, weekStart: number) {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  const from = addDays(date, -((day - weekStart + 7) % 7));
  return { from, to: addDays(from, 6) };
}

/** Today on this device, not in UTC. */
export function today() {
  const d = new Date();
  const pad = (x: number) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Reads typed numbers, including Urdu/Arabic digits. Returns null if it is not a number. */
export function parseNumber(text: string): number | null {
  const ascii = text
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06f0))
    .replace(/٫/g, ".")
    .replace(/[−–]/g, "-")
    .replace(/[٬،,\s]/g, "");
  return /^-?(\d+\.?\d*|\.\d+)$/.test(ascii) ? Number(ascii) : null;
}

/** Whole rupees stay plain; anything with paisa always shows both digits. */
export const formatMoney = (x: number) =>
  x.toLocaleString("en-US", { minimumFractionDigits: toPaisa(x) % 100 ? 2 : 0, maximumFractionDigits: 2 });
export const formatWeight = (x: number) => x.toLocaleString("en-US", { maximumFractionDigits: 3 });

const DAYS = [
  ["Itwar", "اتوار"], ["Peer", "پیر"], ["Mangal", "منگل"], ["Budh", "بدھ"],
  ["Jumerat", "جمعرات"], ["Juma", "جمعہ"], ["Hafta", "ہفتہ"],
] as const;
export const dayNames = DAYS;
export const dayOf = (date: string) => DAYS[new Date(`${date}T00:00:00Z`).getUTCDay()];
export const formatDate = (date: string) => date.split("-").reverse().join("-");

/** First and last day of the month containing date. */
export function monthOf(date: string) {
  const [y, m] = date.split("-").map(Number);
  return { from: `${date.slice(0, 8)}01`, to: new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10) };
}

export const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export type LedgerLine = { date: string; debit: number; credit: number; balance: number } & (
  | { type: "goods"; row: Entry }
  | { type: "payment"; row: Payment }
  | { type: "adjustment"; row: Adjustment }
);

/**
 * A client's khata for from..to, oldest first, with the balance after every line.
 * Debit (udhaar) raises what the client owes; credit (jama) lowers it.
 * Returned goods and negative corrections therefore go on the credit side.
 */
export function ledgerLines(p: { opening_balance: number; opening_date: string; entries: Entry[]; payments: Payment[]; adjustments: Adjustment[] }, from: string, to: string) {
  const opening = statement(p, from, to).previous;
  const moves = [
    ...p.entries.map((row) => ({ type: "goods" as const, row, date: row.entry_date, change: lineInPaisa(row.weight, row.rate) })),
    ...p.adjustments.map((row) => ({ type: "adjustment" as const, row, date: row.adjustment_date, change: toPaisa(row.amount) })),
    ...p.payments.map((row) => ({ type: "payment" as const, row, date: row.payment_date, change: -toPaisa(row.amount) })),
  ]
    .filter((m) => m.date >= from && m.date <= to)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.row.created_at ?? "").localeCompare(b.row.created_at ?? ""));

  let balance = toPaisa(opening);
  let debit = 0;
  let credit = 0;
  const lines = moves.map(({ change, ...m }) => {
    balance += change;
    if (change > 0) debit += change;
    else credit -= change;
    return { ...m, debit: Math.max(change, 0) / 100, credit: Math.max(-change, 0) / 100, balance: balance / 100 } as LedgerLine;
  });
  return { opening, lines, debit: debit / 100, credit: credit / 100, closing: balance / 100 };
}
