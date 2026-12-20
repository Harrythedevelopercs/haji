"use client";

import { useState } from "react";
import { parseNumber, sumMoney, weekOf } from "@/lib/hisab";
import { newId, useLedger } from "@/lib/ledger";
import type { Adjustment, Method, Payment } from "@/lib/types";
import { useShop } from "./app-gate";
import { DayList, type DayRow } from "./day-list";
import { useDay } from "./shell";
import { usePartyField } from "./party-field";
import { Choice, DateBar, formKeys, Field, Message, Title } from "./ui";

type Type = "payment" | "adjustment";
type Editing = { type: "payment"; row: Payment } | { type: "adjustment"; row: Adjustment };
export const METHODS: { value: Method; label: string; ur: string }[] = [
  { value: "cash", label: "Cash", ur: "نقد" },
  { value: "bank", label: "Bank", ur: "بینک" },
  { value: "online", label: "Online", ur: "آن لائن" },
];

export function Receipts() {
  const { date, setDate } = useDay();
  const { shop } = useShop();
  const { payments, adjustments, parties } = useLedger();
  const [editing, setEditing] = useState<Editing | null>(null);
  const [saved, setSaved] = useState(0);
  const name = (id: string) => parties.find((p) => p.id === id)?.name ?? "?";
  const todays = payments.filter((p) => p.payment_date === date);
  const added = adjustments.filter((a) => a.adjustment_date === date);

  const rows: (DayRow & { at: string })[] = [
    ...todays.map((p) => ({
      id: p.id, name: name(p.party_id), amount: p.amount, at: p.created_at ?? "", table: "payments" as const,
      cells: [`Wasooli · ${METHODS.find((m) => m.value === p.method)!.label}`, p.note],
      detail: ["Wasooli", METHODS.find((m) => m.value === p.method)!.label, p.note].filter(Boolean).join(" · "),
    })),
    ...added.map((a) => ({
      id: a.id, name: name(a.party_id), amount: a.amount, at: a.created_at ?? "", table: "adjustments" as const,
      cells: ["Purana baqaya", a.reason],
      detail: ["Purana baqaya", a.reason].filter(Boolean).join(" · "),
    })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const total = sumMoney(todays.map((p) => p.amount));

  function edit(id: string) {
    const payment = todays.find((p) => p.id === id);
    const adjustment = added.find((a) => a.id === id);
    if (payment) setEditing({ type: "payment", row: payment });
    else if (adjustment) setEditing({ type: "adjustment", row: adjustment });
    window.scrollTo({ top: 0 });
  }

  return (
    <div className="space-y-4">
      <Title icon="wasooli" ur="وصولی">Account Receivable</Title>
      <DateBar date={date} week={weekOf(date, shop.week_start)} onChange={(d) => { setEditing(null); setDate(d); }} />
      <ReceiptForm
        key={editing?.row.id ?? `new-${saved}`}
        date={date}
        editing={editing}
        justSaved={saved > 0}
        onDone={() => { setEditing(null); setSaved(saved + 1); }}
        onCancel={() => setEditing(null)}
      />
      <DayList
        table="payments"
        columns={[{ label: "Kya hua", ur: "تفصیل" }, { label: "Note", ur: "نوٹ" }]}
        empty="Is din ki koi wasooli nahi."
        rows={rows}
        total={{ label: "Kul wasooli", amount: total }}
        onEdit={edit}
        onRemoved={(id) => { if (editing?.row.id === id) setEditing(null); }}
      />
    </div>
  );
}

function ReceiptForm({ date, editing, justSaved, onDone, onCancel }: {
  date: string;
  editing: Editing | null;
  justSaved: boolean;
  onDone: () => void;
  onCancel: () => void;
}) {
  const { save } = useLedger();
  const party = usePartyField(editing?.row.party_id);
  const [id] = useState(() => editing?.row.id ?? newId());
  const [type, setType] = useState<Type>(editing?.type ?? "payment");
  const [amount, setAmount] = useState(editing ? String(editing.row.amount) : "");
  const [method, setMethod] = useState<Method>(editing?.type === "payment" ? editing.row.method : "cash");
  const [note, setNote] = useState(editing?.type === "payment" ? editing.row.note : editing?.row.reason ?? "");
  const [day, setDay] = useState(editing?.type === "payment" ? editing.row.payment_date : editing?.row.adjustment_date);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(createParty: boolean) {
    if (busy) return;
    setError(null);
    const value = parseNumber(amount);
    if (!party.name.trim()) return setError("Client ka naam likhein.");
    if (!value || Math.abs(value) < 0.01) return setError("Raqam likhein.");
    // Negative corrections may exist from older data, so allow editing them.
    if (value < 0 && !(type === "adjustment" && editing)) return setError("Raqam minus mein nahi ho sakti.");
    if (!createParty && party.needsConfirm()) return;
    setBusy(true);
    try {
      let partyId = party.party?.id;
      if (!partyId) {
        const made = await party.create();
        if (made.error) return setError(made.error);
        partyId = made.id;
      }
      const failed = type === "payment"
        ? await save("payments", { id, party_id: partyId, payment_date: day || date, amount: value, method, note: note.trim() })
        : await save("adjustments", { id, party_id: partyId, adjustment_date: day || date, amount: value, reason: note.trim() });
      if (failed) return setError(failed);
      onDone();
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card space-y-4" onKeyDown={formKeys} onSubmit={(e) => { e.preventDefault(); void submit(false); }}>
      {editing ? <h3 className="font-bold">{type === "payment" ? "Wasooli" : "Purana baqaya"} theek karein</h3> : (
        <Choice<Type>
          label="Kya likhna hai" value={type} onChange={setType}
          options={[{ value: "payment", label: "Paise mile", ur: "وصولی" }, { value: "adjustment", label: "Purana baqaya", ur: "پچھلا بقایا" }]}
        />
      )}
      <p className="text-sm text-muted">
        {type === "payment" ? "Client ne paise diye. Us ka baqi balance kam hoga." : "Client ke zimme purani raqam jorni hai. Us ka baqi balance barhega."}
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        {party.field}
        <Field label="Raqam" ur="رقم" name="amount" autoComplete="off" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <Field label="Note (zaroori nahi)" ur="نوٹ" name="note" autoComplete="off" value={note} onChange={(e) => setNote(e.target.value)} />
        {editing && <Field label="Tareekh" ur="تاریخ" type="date" required value={day} onChange={(e) => setDay(e.target.value)} />}
      </div>
      {type === "payment" && <Choice label="Paise kaise mile" value={method} options={METHODS} onChange={setMethod} />}
      {party.confirm(() => void submit(true), busy)}
      {error && <Message error>{error}</Message>}
      {justSaved && !editing && !error && !party.name && <Message>✓ Save ho gaya</Message>}
      <div className="flex gap-2">
        <button className="btn min-h-12 flex-1 text-lg" disabled={busy}>{busy ? "Save ho raha hai…" : "Save karo"}</button>
        {editing && <button type="button" className="btn-outline" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}
