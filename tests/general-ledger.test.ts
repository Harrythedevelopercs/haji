import { describe, expect, it } from "vitest";
import { accountLines, buildBooks, report } from "@/lib/general-ledger";
import { addDays, lineAmount, statement, sumMoney } from "@/lib/hisab";
import type { CashType, Method } from "@/lib/types";

let seed = 7;
const r = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const int = (n: number) => Math.floor(r() * n);
const pick = <T,>(xs: readonly T[]) => xs[int(xs.length)];
const day = () => addDays("2025-06-01", int(570)); // crosses two new years
const money = () => (int(3000000) + 1) / 100;
const METHODS: readonly Method[] = ["cash", "bank", "online"];
const TYPES: readonly CashType[] = ["expense", "expense", "drawing", "capital"];
const many = <T,>(n: number, f: (i: number) => T) => Array.from({ length: n }, (_, i) => f(i));

const data = {
  parties: many(12, (i) => ({ id: `p${i}`, name: `Client ${i}`, name_ur: "", phone: "", address: "", opening_balance: money() - 15000, opening_date: day() })),
  items: [{ id: "i", kind: "maal" as const, name: "Qeema" }],
  entries: many(900, (i) => ({ id: `e${i}`, party_id: `p${int(12)}`, item_id: i % 2 ? "i" : null, kind: pick(["maal", "kachra"] as const), entry_date: day(), weight: (int(60000) - 4000 || 1) / 1000, rate: money() / 20, created_at: String(i) })),
  payments: many(400, (i) => ({ id: `y${i}`, party_id: `p${int(12)}`, payment_date: day(), amount: money(), method: pick(METHODS), note: "", created_at: String(i) })),
  adjustments: many(30, (i) => ({ id: `a${i}`, party_id: `p${int(12)}`, adjustment_date: day(), amount: money() - 12000, reason: "" })),
  cashbook: many(300, (i) => { const type = pick(TYPES); return { id: `c${i}`, type, entry_date: day(), category: type === "expense" ? pick(["Bijli", "bijli ", "Mazdoori", "Petrol"]) : "", amount: money(), method: pick(METHODS), note: "" }; }),
};
const books = buildBooks(data);
const PERIODS = [["2025-06-01", "2025-06-30"], ["2025-01-01", "2025-12-31"], ["2026-01-01", "2026-12-31"], ["2026-03-01", "2026-03-31"], ["2025-11-10", "2026-02-10"], ["2030-01-01", "2030-12-31"]];

describe.each(PERIODS)("general ledger %s to %s", (from, to) => {
  const rep = report(books, from, to);
  const closing = (id: string) => rep.trial.find((l) => l.account.id === id)?.closing ?? 0;
  const inside = (d: string) => d >= from && d <= to;

  it("balances: debits = credits, and assets = equity", () => {
    expect(rep.debit).toBe(rep.credit);
    expect(rep.closingDebit).toBe(rep.closingCredit);
    expect(rep.assets).toBe(rep.equity);
    expect(sumMoney(rep.trial.map((l) => l.opening))).toBe(0);
  });
  it("receivable equals every client's own khata added up", () => {
    const nets = data.parties.map((p) => statement({
      ...p,
      entries: data.entries.filter((e) => e.party_id === p.id),
      payments: data.payments.filter((x) => x.party_id === p.id),
      adjustments: data.adjustments.filter((a) => a.party_id === p.id),
    }, from, to).net);
    expect(closing("receivable")).toBe(sumMoney(nets));
  });
  it("cash, bank and online equal money in less money out", () => {
    for (const m of METHODS) {
      const until = <T extends { method: Method }>(xs: T[], d: (x: T) => string) => xs.filter((x) => x.method === m && d(x) <= to);
      expect(closing(m)).toBe(sumMoney([
        ...until(data.payments, (x) => x.payment_date).map((x) => x.amount),
        ...until(data.cashbook, (x) => x.entry_date).map((x) => (x.type === "capital" ? x.amount : -x.amount)),
      ]));
    }
  });
  it("profit is the period's sales less its expenses, without the owner's own money", () => {
    const sales = sumMoney(data.entries.filter((e) => inside(e.entry_date)).map((e) => lineAmount(e.weight, e.rate)));
    const spent = sumMoney(data.cashbook.filter((c) => c.type === "expense" && inside(c.entry_date)).map((c) => c.amount));
    expect([rep.income, rep.expense, rep.profit]).toEqual([sales, spent, sumMoney([sales, -spent])]);
  });
  it("each account's lines run from its opening to its closing balance", () => {
    for (const l of rep.trial) {
      const lines = accountLines(books, l.account.id, l.opening, from, to);
      expect(sumMoney(lines.map((x) => x.debit))).toBe(l.debit);
      expect(sumMoney(lines.map((x) => x.credit))).toBe(l.credit);
      expect(lines.at(-1)?.balance ?? l.opening).toBe(l.closing);
    }
  });
});

it("moves last year's profit to retained, so a new year starts from zero", () => {
  const last = report(books, "2025-01-01", "2025-12-31");
  const next = report(books, "2026-01-01", "2026-12-31");
  for (const l of next.trial) if (l.account.type === "income" || l.account.type === "expense") expect(l.opening).toBe(0);
  expect(next.trial.find((l) => l.account.id === "retained")!.opening).toBe(-last.profit);
});
it("treats an expense typed in different capitals as one account", () => {
  expect(books.accounts.filter((a) => a.type === "expense").map((a) => a.name.toLowerCase())).toEqual(["bijli (kharcha)", "mazdoori (kharcha)", "petrol (kharcha)"]);
});
