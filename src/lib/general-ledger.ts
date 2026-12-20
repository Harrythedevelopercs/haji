// Double-entry books for the whole shop, built from the entries people type.
// Every posting debits one account and credits another by the same amount, so the books always balance.
import { formatMoney, formatWeight, lineInPaisa, toPaisa } from "./hisab";
import type { Adjustment, CashEntry, Entry, Item, Method, Party, Payment } from "./types";

export type AccountType = "asset" | "equity" | "income" | "expense";
export type Account = { id: string; name: string; type: AccountType };
/** Amounts inside this file are whole paisa. */
type Posting = { id: string; date: string; at: string; detail: string; debit: string; credit: string; amount: number };

const FIXED: Account[] = [
  { id: "cash", name: "Cash", type: "asset" },
  { id: "bank", name: "Bank", type: "asset" },
  { id: "online", name: "Online", type: "asset" },
  { id: "receivable", name: "Clients se lena (Receivable)", type: "asset" },
  { id: "capital", name: "Malik ka sarmaya (Capital)", type: "equity" },
  { id: "drawing", name: "Malik ne nikala (Drawings)", type: "equity" },
  { id: "opening", name: "Purana baqaya (Opening)", type: "equity" },
  { id: "retained", name: "Pichle saalon ka munafa (Retained)", type: "equity" },
  { id: "sales-maal", name: "Maal ki bikri (Sales)", type: "income" },
  { id: "sales-kachra", name: "Kachre ki bikri (Sales)", type: "income" },
];

export type Books = { accounts: Account[]; postings: Posting[] };

export function buildBooks(d: {
  parties: Party[]; items: Item[]; entries: Entry[]; payments: Payment[]; adjustments: Adjustment[]; cashbook: CashEntry[];
}): Books {
  const clients = new Map(d.parties.map((p) => [p.id, p.name]));
  const items = new Map(d.items.map((i) => [i.id, i.name]));
  const expenses = new Map<string, Account>();
  const postings: Posting[] = [];

  // A negative amount is the same posting the other way round (returned goods, an opening advance).
  const post = (p: Omit<Posting, "at"> & { at?: string }) => {
    if (!p.amount) return;
    const at = p.at ?? "";
    postings.push(p.amount > 0 ? { ...p, at } : { ...p, at, debit: p.credit, credit: p.debit, amount: -p.amount });
  };
  const text = (...parts: (string | undefined | false)[]) => parts.filter(Boolean).join(" · ");
  const client = (id: string) => clients.get(id) ?? "?";
  const money = (m: Method): string => m;

  for (const p of d.parties) {
    post({ id: `opening-${p.id}`, date: p.opening_date, detail: text(p.name, "Pichla baqaya"), debit: "receivable", credit: "opening", amount: toPaisa(p.opening_balance) });
  }
  for (const e of d.entries) {
    post({
      id: e.id, date: e.entry_date, at: e.created_at, debit: "receivable", credit: `sales-${e.kind}`, amount: lineInPaisa(e.weight, e.rate),
      detail: text(client(e.party_id), items.get(e.item_id ?? "") ?? (e.kind === "maal" ? "Maal" : "Kachra"), `${formatWeight(e.weight)} × ${formatMoney(e.rate)}`),
    });
  }
  for (const p of d.payments) {
    post({ id: p.id, date: p.payment_date, at: p.created_at, detail: text(client(p.party_id), "Wasooli", p.note), debit: money(p.method), credit: "receivable", amount: toPaisa(p.amount) });
  }
  for (const a of d.adjustments) {
    post({ id: a.id, date: a.adjustment_date, at: a.created_at, detail: text(client(a.party_id), "Purana baqaya", a.reason), debit: "receivable", credit: "opening", amount: toPaisa(a.amount) });
  }
  for (const c of d.cashbook) {
    const row = { id: c.id, date: c.entry_date, at: c.created_at, amount: toPaisa(c.amount) };
    if (c.type === "capital") post({ ...row, detail: text("Malik ne lagaya", c.note), debit: money(c.method), credit: "capital" });
    else if (c.type === "drawing") post({ ...row, detail: text("Malik ne nikala", c.note), debit: "drawing", credit: money(c.method) });
    else {
      const name = c.category.trim();
      const id = `expense-${name.toLowerCase()}`;
      if (!expenses.has(id)) expenses.set(id, { id, name: `${name} (Kharcha)`, type: "expense" });
      post({ ...row, detail: text(name, c.note), debit: id, credit: money(c.method) });
    }
  }
  postings.sort((a, b) => a.date.localeCompare(b.date) || a.at.localeCompare(b.at));
  return { accounts: [...FIXED, ...[...expenses.values()].sort((a, b) => a.name.localeCompare(b.name))], postings };
}

export type TrialLine = { account: Account; opening: number; debit: number; credit: number; closing: number };

/**
 * Balances for from..to. Positive is a debit balance, negative a credit balance.
 * Income and expenses start again every January: earlier years sit in retained profit.
 */
export function report({ accounts, postings }: Books, from: string, to: string) {
  const yearStart = `${from.slice(0, 4)}-01-01`;
  const lines = new Map(accounts.map((account) => [account.id, { account, opening: 0, debit: 0, credit: 0 }]));
  const retained = lines.get("retained")!;
  for (const p of postings) {
    if (p.date > to) break;
    for (const side of ["debit", "credit"] as const) {
      const line = lines.get(p[side])!;
      if (p.date >= from) {
        line[side] += p.amount;
        continue;
      }
      const yearly = line.account.type === "income" || line.account.type === "expense";
      (yearly && p.date < yearStart ? retained : line).opening += side === "debit" ? p.amount : -p.amount;
    }
  }

  const all = [...lines.values()].map((l) => ({ ...l, closing: l.opening + l.debit - l.credit }));
  const sum = (xs: typeof all, f: (l: (typeof all)[number]) => number) => xs.reduce((s, l) => s + f(l), 0) / 100;
  const of = (...types: AccountType[]) => all.filter((l) => types.includes(l.account.type));
  return {
    trial: all
      .filter((l) => l.opening || l.debit || l.credit)
      .map((l): TrialLine => ({ account: l.account, opening: l.opening / 100, debit: l.debit / 100, credit: l.credit / 100, closing: l.closing / 100 })),
    /** Totals of the period's postings. */
    debit: sum(all, (l) => l.debit),
    credit: sum(all, (l) => l.credit),
    /** Totals of the closing balances on each side. */
    closingDebit: sum(all, (l) => Math.max(l.closing, 0)),
    closingCredit: sum(all, (l) => Math.max(-l.closing, 0)),
    income: sum(of("income"), (l) => l.credit - l.debit),
    expense: sum(of("expense"), (l) => l.debit - l.credit),
    profit: sum(of("income", "expense"), (l) => l.credit - l.debit),
    /** Profit since January, which belongs to the owner on the balance sheet. */
    yearProfit: -sum(of("income", "expense"), (l) => l.closing) || 0,
    assets: sum(of("asset"), (l) => l.closing),
    equity: -sum(of("equity", "income", "expense"), (l) => l.closing) || 0,
  };
}

/** One account's postings for the period with a running balance, positive for debit. */
export function accountLines({ postings }: Books, accountId: string, opening: number, from: string, to: string) {
  let balance = toPaisa(opening);
  return postings
    .filter((p) => p.date >= from && p.date <= to && (p.debit === accountId || p.credit === accountId))
    .map((p) => {
      const isDebit = p.debit === accountId;
      balance += isDebit ? p.amount : -p.amount;
      return { id: p.id, date: p.date, detail: p.detail, other: isDebit ? p.credit : p.debit, debit: isDebit ? p.amount / 100 : 0, credit: isDebit ? 0 : p.amount / 100, balance: balance / 100 };
    });
}
