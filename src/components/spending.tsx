"use client";

import { useState } from "react";
import { parseNumber, sumMoney, weekOf } from "@/lib/hisab";
import { newId, useLedger } from "@/lib/ledger";
import type { CashEntry, CashType, Method } from "@/lib/types";
import { useShop } from "./app-gate";
import { DayList } from "./day-list";
import { METHODS } from "./receipts";
import { useDay } from "./shell";
import { Choice, DateBar, Field, formKeys, hasMouse, Message, Title } from "./ui";

const TYPES: { value: CashType; label: string; ur: string }[] = [
  { value: "expense", label: "Kharcha", ur: "خرچہ" },
  { value: "drawing", label: "Malik ne nikala", ur: "مالک نے نکالا" },
  { value: "capital", label: "Malik ne lagaya", ur: "مالک نے لگایا" },
];
const HELP: Record<CashType, string> = {
  expense: "Dukan ke paise kis cheez par lage. Ye kisi client ke bill mein nahi jata.",
  drawing: "Malik ne apne liye dukan se paise liye. Ye kharcha nahi gina jata.",
  capital: "Malik ne dukan mein paise daale. Shuru ka cash bhi yahan likhein.",
};
const COMMON = ["Maal ki kharid", "Mazdoori", "Bijli", "Kiraya", "Petrol", "Khana", "Gas", "Marammat"];

/** The shop's own money: expenses and what the owner puts in or takes out. */
export function Spending() {
  const { date, setDate } = useDay();
  const { shop } = useShop();
  const { cashbook, cashbookReady } = useLedger();
  const [editing, setEditing] = useState<CashEntry | null>(null);
  const [saved, setSaved] = useState(0);
  const rows = cashbook.filter((c) => c.entry_date === date).sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""));
  const spent = sumMoney(rows.filter((c) => c.type === "expense").map((c) => c.amount));

  return (
    <div className="space-y-4">
      <Title icon="spending" ur="روز کا خرچہ">Daily Spending</Title>
      {!cashbookReady && <Message error>Ye page abhi save nahi karega. Supabase SQL Editor mein 0003_cashbook.sql chalayein.</Message>}
      <DateBar date={date} week={weekOf(date, shop.week_start)} onChange={(d) => { setEditing(null); setDate(d); }} />
      <SpendingForm
        key={editing?.id ?? `new-${saved}`}
        date={date} editing={editing} justSaved={saved > 0}
        onDone={() => { setEditing(null); setSaved(saved + 1); }}
        onCancel={() => setEditing(null)}
      />
      <DayList
        table="cashbook"
        nameHead={{ label: "Kahan laga", ur: "کہاں لگا" }}
        empty="Is din ka koi kharcha nahi."
        columns={[{ label: "Qisam", ur: "قسم" }, { label: "Kaise diya", ur: "ذریعہ" }, { label: "Note", ur: "نوٹ" }]}
        rows={rows.map((c) => {
          const type = TYPES.find((t) => t.value === c.type)!.label;
          const method = METHODS.find((m) => m.value === c.method)!.label;
          return { id: c.id, name: c.type === "expense" ? c.category : type, cells: [type, method, c.note], detail: [method, c.note].filter(Boolean).join(" · "), amount: c.amount };
        })}
        total={{ label: "Kul kharcha", amount: spent }}
        onEdit={(id) => { setEditing(rows.find((c) => c.id === id)!); window.scrollTo({ top: 0 }); }}
        onRemoved={(id) => { if (editing?.id === id) setEditing(null); }}
      />
    </div>
  );
}

function SpendingForm({ date, editing, justSaved, onDone, onCancel }: { date: string; editing: CashEntry | null; justSaved: boolean; onDone: () => void; onCancel: () => void }) {
  const { save, cashbook } = useLedger();
  const [id] = useState(() => editing?.id ?? newId());
  const [focus] = useState(hasMouse);
  const [type, setType] = useState<CashType>(editing?.type ?? "expense");
  const [category, setCategory] = useState(editing?.category ?? "");
  const [amount, setAmount] = useState(editing ? String(editing.amount) : "");
  const [method, setMethod] = useState<Method>(editing?.method ?? "cash");
  const [note, setNote] = useState(editing?.note ?? "");
  const [day, setDay] = useState(editing?.entry_date);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const used = cashbook.map((c) => c.category.trim()).filter(Boolean);
  const options = [...new Map([...used, ...COMMON].map((c) => [c.toLowerCase(), c])).values()];

  async function submit() {
    if (busy) return;
    const value = parseNumber(amount);
    if (type === "expense" && !category.trim()) return setError("Likhein ke paise kis cheez par lage.");
    if (!value || value < 0.01) return setError("Raqam likhein.");
    setError(null);
    setBusy(true);
    // The same expense typed in different capitals stays one account.
    const name = type === "expense" ? options.find((o) => o.toLowerCase() === category.trim().toLowerCase()) ?? category.trim() : "";
    const failed = await save("cashbook", { id, type, entry_date: day || date, category: name, amount: value, method, note: note.trim() });
    setBusy(false);
    if (failed) setError(failed);
    else onDone();
  }

  return (
    <form className="card space-y-4" onKeyDown={formKeys} onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      {editing && <h3 className="font-bold">Entry theek karein</h3>}
      <Choice<CashType> label="Kya likhna hai" value={type} onChange={setType} options={TYPES} />
      <p className="text-sm text-muted">{HELP[type]}</p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {type === "expense" && <Field label="Kis cheez par laga" ur="کس چیز پر" name="category" autoComplete="off" autoFocus={focus} placeholder="Jaise: Bijli" options={options} value={category} onChange={(e) => setCategory(e.target.value)} />}
        <Field label="Raqam" ur="رقم" name="amount" autoComplete="off" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <Field label="Kis ko diya / note (zaroori nahi)" ur="نوٹ" name="note" autoComplete="off" value={note} onChange={(e) => setNote(e.target.value)} />
        {editing && <Field label="Tareekh" ur="تاریخ" type="date" required value={day} onChange={(e) => setDay(e.target.value)} />}
      </div>
      <Choice label="Paise kahan se" value={method} options={METHODS} onChange={setMethod} />
      {error && <Message error>{error}</Message>}
      {justSaved && !editing && !error && !amount && <Message>✓ Save ho gaya</Message>}
      <div className="flex gap-2">
        <button className="btn min-h-12 flex-1 text-lg" disabled={busy}>{busy ? "Save ho raha hai…" : "Save karo"}</button>
        {editing && <button type="button" className="btn-outline" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}
