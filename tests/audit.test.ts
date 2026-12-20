// Cross-checks the ledger against two independent calculations: the old app's formula and Postgres.
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { addDays, fullPeriod, ledgerLines, lineAmount, monthOf, statement, sumMoney, sumWeight, totals, weekOf, type PartyLedger } from "@/lib/hisab";

// Repeatable random numbers, so a failure can be reproduced.
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const START = "2026-10-01";
const FOREVER = ["0001-01-01", "9999-12-31"] as const;

function makeLedger(r: () => number, decimals: boolean): PartyLedger {
  const int = (max: number) => Math.floor(r() * max);
  const day = () => addDays(START, int(90));
  const money = (max: number) => (decimals ? Math.round(r() * max * 100) / 100 : int(max)) + 1;
  const many = <T,>(max: number, f: () => T) => Array.from({ length: int(max) }, f);
  return {
    opening_balance: money(40000) - 20000,
    opening_date: START,
    entries: many(60, () => ({ entry_date: day(), weight: decimals ? (int(90000) + 1) / 1000 : (int(900) + 1) / 10, rate: decimals ? money(1500) : int(1500) + 1 })),
    payments: many(30, () => ({ payment_date: day(), amount: money(30000) })),
    adjustments: many(5, () => ({ adjustment_date: day(), amount: money(8000) - 4000 || 1 })),
  };
}

/** The old dashboard's calc(), copied as it was: balance changes in the period counted as "previous". */
function oldCalc(p: PartyLedger, F: string, T: string) {
  let prev = p.opening_balance, g = 0, pay = 0;
  for (const a of p.adjustments) if (a.adjustment_date <= T) prev += a.amount;
  for (const e of p.entries) {
    if (e.entry_date < F) prev += e.weight * e.rate;
    else if (e.entry_date <= T) g += e.weight * e.rate;
  }
  for (const x of p.payments) {
    if (x.payment_date < F) prev -= x.amount;
    else if (x.payment_date <= T) pay += x.amount;
  }
  return { prev, g, pay, net: prev + g - pay };
}

describe("against the old dashboard", () => {
  it("gives the same figures for 300 random clients over every week", () => {
    const r = random(1);
    for (let i = 0; i < 300; i++) {
      const p = makeLedger(r, false);
      for (let d = START; d < "2027-01-05"; d = addDays(d, 7)) {
        const { from, to } = weekOf(d, 5);
        if (to < START) continue;
        const now = statement(p, from, to), old = oldCalc(p, from, to);
        expect(now.net).toBeCloseTo(old.net, 2);
        expect(now.goods).toBeCloseTo(old.g, 2);
        expect(now.received).toBeCloseTo(old.pay, 2);
        expect(now.previous + now.adjustments).toBeCloseTo(old.prev, 2);
      }
    }
  });
});

describe("rules that must always hold", () => {
  const r = random(2);
  const ledgers = Array.from({ length: 200 }, () => makeLedger(r, true));

  it("each week starts exactly where the last one ended, and the last equals the balance", () => {
    for (const p of ledgers) {
      let week = weekOf(START, 5);
      let last = statement(p, week.from, week.to).net;
      while (week.to < "2027-01-10") {
        week = weekOf(addDays(week.to, 1), 5);
        const s = statement(p, week.from, week.to);
        expect(s.previous).toBe(last);
        last = s.net;
      }
      expect(last).toBe(statement(p, ...FOREVER).net);
    }
  });
  it("the lines printed on a bill add up to its totals", () => {
    for (const p of ledgers) {
      const { from, to } = monthOf("2026-11-15");
      const s = statement(p, from, to);
      const inside = (d: string) => d >= from && d <= to;
      expect(sumMoney(p.entries.filter((e) => inside(e.entry_date)).map((e) => lineAmount(e.weight, e.rate)))).toBe(s.goods);
      expect(sumMoney(p.payments.filter((x) => inside(x.payment_date)).map((x) => x.amount))).toBe(s.received);
      expect(sumMoney([s.previous, s.goods, s.adjustments, -s.received])).toBe(s.net);
    }
  });
  it("receivable less advance is the sum of every balance", () => {
    const nets = ledgers.map((p) => statement(p, ...FOREVER).net);
    expect(totals(nets).net).toBe(sumMoney(nets));
  });
  it("adds weights without drift", () => expect(sumWeight(Array(1000).fill(0.1))).toBe(100));
});

describe("a bill for all days", () => {
  it("ends on the client's balance, even when the opening balance is dated last", () => {
    const p: PartyLedger = {
      opening_balance: 5000, opening_date: "2026-12-20", payments: [], adjustments: [],
      entries: [{ entry_date: "2026-12-10", weight: 1, rate: 900 }],
    };
    const { from, to } = fullPeriod(p, "2026-12-20");
    expect(statement(p, from, to).net).toBe(5900);
    for (const q of Array.from({ length: 50 }, ((r) => () => makeLedger(r, true))(random(3)))) {
      const all = fullPeriod(q, "2026-12-20");
      expect(statement(q, all.from, all.to).net).toBe(statement(q, ...FOREVER).net);
    }
  });
});

describe("against Postgres", () => {
  let db: PGlite;
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
      create role anon; create role authenticated;
      create schema auth; create table auth.users (id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;`);
    for (const f of ["0001_init", "0002_protect_clients"]) await db.exec(readFileSync(`supabase/migrations/${f}.sql`, "utf8"));
  }, 60_000);

  it("matches exact decimal arithmetic for 40 clients", async () => {
    const r = random(4);
    const shop = (await db.query<{ id: string }>("insert into shops (name) values ('S') returning id")).rows[0].id;
    for (let i = 0; i < 40; i++) {
      const p = makeLedger(r, true);
      const id = (await db.query<{ id: string }>("insert into parties (shop_id, name, opening_balance) values ($1, $2, $3) returning id", [shop, `C${i}`, p.opening_balance])).rows[0].id;
      const insert = (table: string, cols: string, rows: unknown[][]) => rows.length
        ? db.query(`insert into ${table} (shop_id, party_id, ${cols}) values ${rows.map((v) => `('${shop}','${id}',${v.map((x) => `'${x}'`).join(",")})`).join(",")}`)
        : null;
      await insert("entries", "kind, entry_date, weight, rate", p.entries.map((e) => ["maal", e.entry_date, e.weight, e.rate]));
      await insert("payments", "payment_date, amount", p.payments.map((x) => [x.payment_date, x.amount]));
      await insert("adjustments", "adjustment_date, amount", p.adjustments.map((a) => [a.adjustment_date, a.amount]));
      const [row] = (await db.query<{ net: string }>(`
        select opening_balance
          + coalesce((select sum(amount) from entries where party_id = p.id), 0)
          + coalesce((select sum(amount) from adjustments where party_id = p.id), 0)
          - coalesce((select sum(amount) from payments where party_id = p.id), 0) as net
        from parties p where id = $1`, [id])).rows;
      expect(statement(p, ...FOREVER).net).toBe(Number(row.net));
    }
  }, 60_000);

  it("rounds 5,000 random lines the same way", async () => {
    const r = random(5);
    const lines = Array.from({ length: 5000 }, () => [Math.floor(r() * 200000 - 20000) / 1000, Math.floor(r() * 500000) / 100]);
    const { rows } = await db.query<{ a: string }>(
      `select round(w::numeric(10,3) * r::numeric(10,2), 2) a from unnest($1::text[], $2::text[]) with ordinality t(w, r, n) order by n`,
      [lines.map((l) => String(l[0])), lines.map((l) => String(l[1]))]);
    rows.forEach((row, i) => expect(lineAmount(lines[i][0], lines[i][1]) || 0).toBe(Number(row.a)));
  });

  it("will not delete a client who still has entries, or add entries to a deleted client", async () => {
    const id = (await db.query<{ id: string }>("select party_id id from entries limit 1")).rows[0].id;
    await expect(db.query("update parties set deleted_at = now() where id = $1", [id])).rejects.toThrow(/still has entries/);
    const shop = (await db.query<{ id: string }>("select id from shops")).rows[0].id;
    const gone = (await db.query<{ id: string }>("insert into parties (shop_id, name) values ($1, 'Gone') returning id", [shop])).rows[0].id;
    await db.query("update parties set deleted_at = now() where id = $1", [gone]);
    await expect(db.query("insert into payments (shop_id, party_id, payment_date, amount) values ($1, $2, '2026-12-20', 5)", [shop, gone])).rejects.toThrow(/deleted/);
  });
});

describe("client ledger (khata)", () => {
  it("runs from the previous balance to the closing balance, and agrees with the bill", () => {
    const r = random(6);
    for (let i = 0; i < 200; i++) {
      const p = makeLedger(r, true);
      const id = () => ({ id: String(r()), party_id: "c", created_at: String(r()) });
      const book = {
        ...p,
        entries: p.entries.map((e, n) => ({ ...e, ...id(), item_id: null, kind: "maal" as const, weight: n % 9 ? e.weight : -e.weight })),
        payments: p.payments.map((x) => ({ ...x, ...id(), method: "cash" as const, note: "" })),
        adjustments: p.adjustments.map((a) => ({ ...a, ...id(), reason: "" })),
      };
      const { from, to } = monthOf("2026-11-15");
      const khata = ledgerLines(book, from, to);
      const s = statement(book, from, to);
      expect(khata.opening).toBe(s.previous);
      expect(khata.closing).toBe(s.net);
      expect(sumMoney([khata.opening, khata.debit, -khata.credit])).toBe(khata.closing);
      let balance = khata.opening;
      for (const l of khata.lines) {
        balance = sumMoney([balance, l.debit, -l.credit]);
        expect(l.balance).toBe(balance);
        expect(l.debit * l.credit).toBe(0);
      }
      expect(khata.lines.map((l) => l.date)).toEqual(khata.lines.map((l) => l.date).sort());
    }
  });
});
