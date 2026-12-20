"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { statement } from "./hisab";
import { errorText, supabase } from "./supabase";
import type { TableName, Tables } from "./types";

const COLUMNS: Record<TableName, string> = {
  parties: "id, name, name_ur, phone, address, opening_balance, opening_date",
  items: "id, kind, name",
  entries: "id, party_id, item_id, kind, entry_date, weight, rate, created_at",
  payments: "id, party_id, payment_date, amount, method, note, created_at",
  adjustments: "id, party_id, adjustment_date, amount, reason, created_at",
  cashbook: "id, type, entry_date, category, amount, method, note, created_at",
};
const PAGE = 1000;
const FIRST_ID = "00000000-0000-0000-0000-000000000000";

// Counts saves, so a slow reload cannot overwrite something saved after it began.
let changes = 0;

type Data = { [T in TableName]: Tables[T][] } & {
  /** False until 0003_cashbook.sql has been run; everything else still works. */
  cashbookReady: boolean;
};

async function fetchTable<T extends TableName>(table: T, shopId: string): Promise<Tables[T][]> {
  const rows: Tables[T][] = [];
  // Continues after the last id instead of counting rows, so entries saved on another device during
  // loading cannot make a row repeat or go missing. Stops only on an empty page, because the server
  // may send fewer rows than asked.
  for (;;) {
    const { data, error } = await supabase
      .from(table)
      .select(COLUMNS[table])
      .eq("shop_id", shopId)
      .is("deleted_at", null)
      .order("id")
      .gt("id", rows.at(-1)?.id ?? FIRST_ID)
      .limit(PAGE);
    if (error) throw error;
    if (!data.length) return rows;
    rows.push(...(data as unknown as Tables[T][]));
  }
}

async function fetchAll(shopId: string): Promise<Data> {
  const [entries, payments, adjustments, cashbook] = await Promise.all([
    fetchTable("entries", shopId),
    fetchTable("payments", shopId),
    fetchTable("adjustments", shopId),
    fetchTable("cashbook", shopId).catch((e) => {
      if (e?.code === "PGRST205") return null;
      throw e;
    }),
  ]);
  // Loaded last, so every entry above finds its client even if that client was added a moment ago.
  const [parties, items] = await Promise.all([fetchTable("parties", shopId), fetchTable("items", shopId)]);
  parties.sort((a, b) => a.name.localeCompare(b.name));
  return { parties, items, entries, payments, adjustments, cashbook: cashbook ?? [], cashbookReady: cashbook !== null };
}

/** Works on plain http too, where crypto.randomUUID is missing (testing from a phone). */
export function newId() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const hex = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}

type Ledger = Data & {
  /** Adds or changes a row. Returns an error message, or null when saved. */
  save: <T extends TableName>(table: T, row: Tables[T]) => Promise<string | null>;
  remove: (table: TableName, id: string) => Promise<string | null>;
  statementOf: (partyId: string, from: string, to: string) => ReturnType<typeof statement>;
  balanceOf: (partyId: string) => number;
};

const LedgerContext = createContext<Ledger | null>(null);

export function useLedger() {
  const value = useContext(LedgerContext);
  if (!value) throw new Error("useLedger must be used inside LedgerProvider");
  return value;
}

/** Loads the whole ledger once, so every tab is instant and shows the same numbers. */
export function LedgerProvider({ shopId, children }: { shopId: string; children: ReactNode }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const before = changes;
    try {
      const fresh = await fetchAll(shopId);
      // Something was saved while loading, so this copy may be missing it.
      if (changes === before) setData(fresh);
      setError(null);
    } catch (e) {
      setError(errorText(e as { message: string }));
    }
  }, [shopId]);

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") void load();
    };
    // Picks up what other devices saved when the app comes back to the front.
    document.addEventListener("visibilitychange", refresh);
    const first = setTimeout(load);
    return () => {
      clearTimeout(first);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [load]);

  const save = useCallback<Ledger["save"]>(async (table, row) => {
    changes++;
    // The id is made on the device, so retrying after a lost connection cannot save twice.
    const { data: saved, error } = await supabase
      .from(table)
      .upsert({ ...row, shop_id: shopId })
      .select(COLUMNS[table])
      .single();
    changes++;
    if (error) return errorText(error);
    setData((d) => {
      if (!d) return d;
      const rows = [...d[table].filter((r) => r.id !== row.id), saved as unknown as (typeof d)[typeof table][number]];
      if (table === "parties") (rows as Tables["parties"][]).sort((a, b) => a.name.localeCompare(b.name));
      return { ...d, [table]: rows };
    });
    return null;
  }, [shopId]);

  const remove = useCallback<Ledger["remove"]>(async (table, id) => {
    changes++;
    const { error } = await supabase
      .from(table)
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", id)
      .select("id")
      .single();
    changes++;
    if (error) return errorText(error);
    setData((d) => d && { ...d, [table]: d[table].filter((r) => r.id !== id) });
    return null;
  }, []);

  const value = useMemo<Ledger | null>(() => {
    if (!data) return null;
    const books = new Map(
      data.parties.map((p) => [p.id, {
        opening_balance: p.opening_balance,
        opening_date: p.opening_date,
        entries: [] as Tables["entries"][],
        payments: [] as Tables["payments"][],
        adjustments: [] as Tables["adjustments"][],
      }]),
    );
    for (const e of data.entries) books.get(e.party_id)?.entries.push(e);
    for (const p of data.payments) books.get(p.party_id)?.payments.push(p);
    for (const a of data.adjustments) books.get(a.party_id)?.adjustments.push(a);
    const statementOf: Ledger["statementOf"] = (id, from, to) => {
      const book = books.get(id);
      if (!book) throw new Error(`Unknown party ${id}`);
      return statement(book, from, to);
    };
    return { ...data, save, remove, statementOf, balanceOf: (id) => statementOf(id, "0001-01-01", "9999-12-31").net };
  }, [data, save, remove]);

  if (!value) {
    return error ? (
      <div className="card space-y-3">
        <p role="alert" className="text-owed">{error}</p>
        <button className="btn" onClick={() => { setError(null); void load(); }}>Dobara koshish</button>
      </div>
    ) : (
      <p role="status" className="p-8 text-center text-muted">Hisab khul raha hai…</p>
    );
  }
  return (
    <LedgerContext value={value}>
      {error && <p role="alert" className="card mb-4 text-owed print:hidden">Naya hisab nahi aa saka: {error}</p>}
      {children}
    </LedgerContext>
  );
}
