"use client";

import Link from "next/link";
import { useState } from "react";
import { formatMoney, formatWeight, formatDate, lineAmount, parseNumber, sameName, sumMoney, sumWeight, today, weekOf } from "@/lib/hisab";
import { newId, useLedger } from "@/lib/ledger";
import type { Entry, Kind } from "@/lib/types";
import { useShop } from "./app-gate";
import { useDay } from "./shell";
import { usePartyField } from "./party-field";
import { Choice, DateBar, formKeys, Field, Message, Title } from "./ui";
import { DayList } from "./day-list";

const MAX_ROWS = 300;

export function Goods() {
  const [kind, setKind] = useState<Kind>("maal");
  const { date, setDate } = useDay();
  const { shop } = useShop();
  const { entries, items, parties, payments } = useLedger();
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Entry | null>(null);
  const [saved, setSaved] = useState(0);
  const name = (id: string) => parties.find((p) => p.id === id)?.name ?? "?";
  const q = query.trim().toLowerCase();
  const found = new Set(parties.filter((p) => p.name.toLowerCase().includes(q) || p.name_ur.includes(q)).map((p) => p.id));
  // Searching shows a party's whole history; otherwise only the chosen day.
  const matches = entries
    .filter((e) => (q ? found.has(e.party_id) : e.entry_date === date))
    .sort((a, b) => b.entry_date.localeCompare(a.entry_date) || (b.created_at ?? "").localeCompare(a.created_at ?? ""));
  const rows = matches.slice(0, MAX_ROWS);
  const received = sumMoney(payments.filter((p) => p.payment_date === date).map((p) => p.amount));
  const weight = sumWeight(matches.map((e) => e.weight));
  const amount = sumMoney(matches.map((e) => lineAmount(e.weight, e.rate)));

  return (
    <div className="space-y-4">
      <Title icon="maal" ur="روز کا مال">Daily Items</Title>
      <DateBar date={date} week={weekOf(date, shop.week_start)} onChange={(d) => { setEditing(null); setDate(d); }} />
      <GoodsForm
        key={editing?.id ?? `new-${saved}`}
        kind={kind}
        onKind={setKind}
        date={date}
        entry={editing}
        justSaved={saved > 0}
        onDone={() => { setEditing(null); setSaved(saved + 1); }}
        onCancel={() => setEditing(null)}
      />
      <input className="field" type="search" aria-label="Client ka purana hisab talash" placeholder="Client ka purana hisab talash karein" value={query} onChange={(e) => setQuery(e.target.value)} />
      {matches.length > MAX_ROWS && <p className="text-sm text-muted">Sirf aakhri {MAX_ROWS} entries dikh rahi hain. Total sab {matches.length} entries ka hai.</p>}
      <DayList
        table="entries"
        empty={q ? "Is naam ki koi entry nahi mili." : "Is din ki koi entry nahi."}
        columns={[
          { label: "Tareekh", ur: "تاریخ" },
          { label: "Item", ur: "آئٹم" },
          { label: "Wazan", ur: "وزن", number: true, phone: true, total: formatWeight(weight) },
          { label: "Rate", ur: "ریٹ", number: true, phone: true },
        ]}
        rows={rows.map((e) => {
          const item = [e.kind === "kachra" && "Kachra", items.find((i) => i.id === e.item_id)?.name].filter(Boolean).join(" · ");
          const day = formatDate(e.entry_date);
          return {
            id: e.id,
            name: name(e.party_id),
            cells: [day, item, formatWeight(e.weight), formatMoney(e.rate)],
            detail: [q && day, item].filter(Boolean).join(" · "),
            amount: lineAmount(e.weight, e.rate),
          };
        })}
        total={{ label: "Total", amount }}
        onEdit={(id) => { setEditing(rows.find((e) => e.id === id)!); window.scrollTo({ top: 0 }); }}
        onRemoved={(id) => { if (editing?.id === id) setEditing(null); }}
      />
      {received !== 0 && !q && (
        <Link href="/wasooli" className="card flex justify-between font-semibold">
          <span>{date === today() ? "Aaj" : "Is din"} ki wasooli dekhein</span>
          <span className="tabular-nums text-advance">{formatMoney(received)}</span>
        </Link>
      )}
    </div>
  );
}

function GoodsForm({ kind: newKind, onKind, date, entry, justSaved, onDone, onCancel }: {
  kind: Kind;
  onKind: (k: Kind) => void;
  date: string;
  entry: Entry | null;
  justSaved: boolean;
  onDone: () => void;
  onCancel: () => void;
}) {
  const { items, save } = useLedger();
  const party = usePartyField(entry?.party_id);
  const [id] = useState(() => entry?.id ?? newId());
  const [paymentId] = useState(newId);
  const [paid, setPaid] = useState("");
  const [item, setItem] = useState(() => items.find((i) => i.id === entry?.item_id)?.name ?? "");
  const [weight, setWeight] = useState(entry ? String(entry.weight) : "");
  const [rate, setRate] = useState(entry ? String(entry.rate) : "");
  const [day, setDay] = useState(entry?.entry_date);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [oldKind, setOldKind] = useState(entry?.kind);
  const kind = oldKind ?? newKind;
  const kinds = items.filter((i) => i.kind === kind);
  const w = parseNumber(weight);
  const r = parseNumber(rate);
  const p = parseNumber(paid);
  const hasGoods = Boolean(weight.trim() || rate.trim());

  async function store(partyId: string) {
    const failed = hasGoods ? await storeGoods(partyId) : null;
    if (failed || !p) return failed;
    return save("payments", { id: paymentId, party_id: partyId, payment_date: date, amount: p, method: "cash", note: "" });
  }

  async function storeGoods(partyId: string) {
    let itemId: string | null = null;
    if (item.trim()) {
      itemId = kinds.find((i) => sameName(i.name, item))?.id ?? null;
      if (!itemId) {
        itemId = newId();
        const failed = await save("items", { id: itemId, kind, name: item.trim() });
        if (failed) return failed;
      }
    }
    return save("entries", { id, kind, party_id: partyId, item_id: itemId, entry_date: day || date, weight: w!, rate: r! });
  }

  async function submit(createParty: boolean) {
    if (busy) return;
    setError(null);
    if (!party.name.trim()) return setError("Client ka naam likhein.");
    if (paid.trim() && (!p || p < 0.01)) return setError("Wasooli mein sahi raqam likhein.");
    if (hasGoods || !p) {
      if (!w || Math.abs(w) < 0.001) return setError("Wazan likhein.");
      if (!r || r < 0.01) return setError("Rate likhein.");
    }
    if (!createParty && party.needsConfirm()) return;
    setBusy(true);
    try {
      let partyId = party.party?.id;
      if (!partyId) {
        const made = await party.create();
        if (made.error) return setError(made.error);
        partyId = made.id;
      }
      const failed = await store(partyId);
      if (failed) return setError(failed);
      onDone();
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card space-y-4" onKeyDown={formKeys} onSubmit={(e) => { e.preventDefault(); void submit(false); }}>
      {entry && <h3 className="font-bold">Entry theek karein</h3>}
      <Choice<Kind>
        label="Kya diya" value={kind} onChange={entry ? setOldKind : onKind}
        options={[{ value: "maal", label: "Maal", ur: "مال" }, { value: "kachra", label: "Kachra", ur: "کچرا" }]}
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_1fr]">
        {party.field}
        <Field label="Item" ur="آئٹم" name="item" autoComplete="off" options={kinds.map((i) => i.name)} value={item} onChange={(e) => setItem(e.target.value)} />
        <Field label="Wazan (kg)" ur="وزن" name="weight" autoComplete="off" inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} />
        <Field label="Rate" ur="ریٹ" name="rate" autoComplete="off" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} />
        {!entry && <Field label="Wasooli (agar mili)" ur="وصولی" name="paid" autoComplete="off" inputMode="decimal" value={paid} onChange={(e) => setPaid(e.target.value)} />}
        {entry && <Field label="Tareekh" ur="تاریخ" type="date" required value={day} onChange={(e) => setDay(e.target.value)} />}
      </div>
      <p className="flex items-baseline justify-between text-lg">
        <span>Raqam</span>
        <span className="text-2xl font-bold tabular-nums">{w && r ? formatMoney(lineAmount(w, r)) : "0"}</span>
      </p>
      {w !== null && w < 0 && <p className="text-sm font-semibold text-owed">Minus wazan ka matlab maal wapas aaya. Client ka balance kam hoga.</p>}
      {party.confirm(() => void submit(true), busy)}
      {error && <Message error>{error}</Message>}
      {justSaved && !entry && !error && !party.name && <Message>✓ Save ho gaya</Message>}
      <div className="flex gap-2">
        <button className="btn min-h-12 flex-1 text-lg" disabled={busy}>{busy ? "Save ho raha hai…" : "Save karo"}</button>
        {entry && <button type="button" className="btn-outline" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}
