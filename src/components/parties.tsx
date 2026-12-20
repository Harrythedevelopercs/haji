"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { parseNumber, today } from "@/lib/hisab";
import { newId, useLedger } from "@/lib/ledger";
import type { Party } from "@/lib/types";
import { useShop } from "./app-gate";
import { billHref } from "./bill";
import { formKeys, Field, Message, Money, Title } from "./ui";

export function Parties() {
  const { parties, balanceOf } = useLedger();
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Party | "new" | null>(null);
  const q = query.trim().toLowerCase();
  const shown = parties.filter((p) => p.name.toLowerCase().includes(q) || p.name_ur.includes(q) || p.phone.includes(q));
  const close = () => setEditing(null);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Title icon="parties" ur="کلائنٹس">Clients</Title>
        {!editing && <button className="btn" onClick={() => setEditing("new")}>+ Naya client</button>}
      </div>
      {editing && <PartyForm key={editing === "new" ? "new" : editing.id} party={editing === "new" ? null : editing} onClose={close} />}
      {parties.length === 0 && !editing && <p className="card text-center text-muted">Abhi koi client nahi. “Naya client” dabayein.</p>}
      {parties.length > 0 && (
        <>
          <input className="field" type="search" aria-label="Client talash" placeholder="Naam ya phone se talash" value={query} onChange={(e) => setQuery(e.target.value)} />
          {shown.length === 0 && <p className="text-muted">Is naam ka koi client nahi mila.</p>}
          <ul className="space-y-2">
            {shown.map((p) => {
              const balance = balanceOf(p.id);
              return (
                <li key={p.id} className="card flex flex-wrap items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-lg font-bold">{p.name} <bdi className="font-normal">{p.name_ur}</bdi></p>
                    {p.phone && <p className="text-sm text-muted">{p.phone}</p>}
                    <p>{balance < 0 ? "Advance" : "Baqi"}: <Money value={balance} className="text-lg" /></p>
                  </div>
                  <div className="flex gap-2">
                    <button className="btn-outline" aria-label={`${p.name} badlein`} onClick={() => { setEditing(p); window.scrollTo({ top: 0 }); }}>Badlo</button>
                    <Link className="btn-outline" aria-label={`${p.name} ka bill`} href={billHref(p.id)}>Bill</Link>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}

function PartyForm({ party, onClose }: { party: Party | null; onClose: () => void }) {
  const { save, remove, entries, payments, adjustments } = useLedger();
  const { role } = useShop();
  const [id] = useState(() => party?.id ?? newId());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const used = [entries, payments, adjustments].some((rows) => rows.some((r) => r.party_id === id));

  async function run(action: () => Promise<string | null>) {
    setBusy(true);
    const failed = await action();
    setBusy(false);
    if (failed) setError(failed);
    else onClose();
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const text = (name: string) => String(data.get(name) ?? "").trim();
    const opening = text("opening_balance") === "" ? 0 : parseNumber(text("opening_balance"));
    if (!text("party_name")) return setError("Client ka naam likhein.");
    if (opening === null) return setError("Balance mein sirf number likhein.");
    setError(null);
    await run(() => save("parties", {
      id,
      name: text("party_name"),
      name_ur: text("party_urdu"),
      phone: text("party_phone"),
      address: text("party_place"),
      opening_balance: opening,
      opening_date: text("opening_date"),
    }));
  }

  return (
    <form onSubmit={submit} onKeyDown={formKeys} autoComplete="off" className="card space-y-4">
      <h3 className="font-bold">{party ? `${party.name} ki maloomat` : "Naya client"}</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Client ka naam" ur="کلائنٹ کا نام" name="party_name" autoComplete="off" placeholder="Jaise: Ali Hotel" defaultValue={party?.name} autoFocus />
        <Field label="Phone" ur="فون" name="party_phone" autoComplete="off" type="tel" defaultValue={party?.phone} />
        <Field label="Pichla baqaya" ur="پچھلا بقایا" name="opening_balance" autoComplete="off" defaultValue={party?.opening_balance || ""} placeholder="0" />
        <Field label="Baqaya kis tareekh ka hai" ur="تاریخ" name="opening_date" type="date" defaultValue={party?.opening_date ?? today()} required />
        <Field label="Urdu naam (zaroori nahi)" ur="اردو نام" name="party_urdu" autoComplete="off" lang="ur" dir="rtl" defaultValue={party?.name_ur} />
        <Field label="Pata (zaroori nahi)" ur="پتہ" name="party_place" autoComplete="off" defaultValue={party?.address} />
      </div>
      <p className="text-sm text-muted">Client se paise lene hain to seedhi raqam likhein. Client ka advance hai to minus lagayein, jaise -500.</p>
      {error && <Message error>{error}</Message>}
      <div className="flex flex-wrap gap-2">
        <button className="btn flex-1" disabled={busy}>{busy ? "Save ho raha hai…" : "Save karo"}</button>
        <button type="button" className="btn-outline" onClick={onClose}>Cancel</button>
        {party && role === "owner" && !used && (
          <button
            type="button" className="btn-outline" disabled={busy}
            onClick={() => window.confirm(`${party.name} ko mitayein?`) && run(() => remove("parties", party.id))}
          >
            Mitao
          </button>
        )}
      </div>
    </form>
  );
}
