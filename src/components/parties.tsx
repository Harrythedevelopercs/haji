"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { formatMoney, parseNumber, today, totals } from "@/lib/hisab";
import { newId, useLedger } from "@/lib/ledger";
import type { Party } from "@/lib/types";
import { useShop } from "./app-gate";
import { billHref, ledgerHref } from "./statement-tools";
import { Choice, formKeys, Field, Message, Money, Title, Ur } from "./ui";

export function Parties() {
  const { parties, balanceOf } = useLedger();
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Party | "new" | null>(null);
  const q = query.trim().toLowerCase();
  const shown = parties.filter((p) => p.name.toLowerCase().includes(q) || p.name_ur.includes(q) || p.phone.includes(q));
  const sum = totals(shown.map((p) => balanceOf(p.id)));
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
          <div className="overflow-x-auto">
            <table className="ledger">
              <thead>
                <tr>
                  <th className="text-left">Client <Ur className="block font-normal">کلائنٹ</Ur></th>
                  <th className="text-left max-sm:hidden">Phone <Ur className="block font-normal">فون</Ur></th>
                  <th className="n">Baqi <Ur className="block font-normal">باقی بقایا</Ur></th>
                  <th><span className="sr-only">Badlo</span></th>
                </tr>
              </thead>
              <tbody>
                {shown.map((p) => (
                  <tr key={p.id}>
                    <td className="text-base">
                      <Link href={ledgerHref(p.id)} aria-label={`${p.name} ka khata`} className="font-semibold text-link underline underline-offset-2">{p.name}</Link> <bdi>{p.name_ur}</bdi>
                      <span className="block text-sm text-muted sm:hidden">{p.phone}</span>
                    </td>
                    <td className="max-sm:hidden">{p.phone}</td>
                    <td className="n text-base"><Money value={balanceOf(p.id)} /></td>
                    <td className="w-0">
                      <div className="flex justify-end gap-2">
                        <Link className="btn-outline max-sm:hidden" aria-label={`${p.name} ka bill`} href={billHref(p.id)}>Bill</Link>
                        <button className="btn-outline" aria-label={`${p.name} badlein`} onClick={() => { setEditing(p); window.scrollTo({ top: 0 }); }}>Badlo</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>Kul lena hai · <Ur>کل لینا ہے</Ur></td>
                  <td className="max-sm:hidden" />
                  <td className="n text-base"><Money value={sum.receivable} /></td>
                  <td />
                </tr>
                <tr>
                  <td>Kul advance · <Ur>کل ایڈوانس</Ur></td>
                  <td className="max-sm:hidden" />
                  <td className="n text-base text-advance">{formatMoney(sum.advance)}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
          <p className="text-sm text-muted">Naam dabane se us ka poora khata khulta hai. Laal = client se lena hai. Hara (Advance) = client ne zyada paise diye hue hain.</p>
        </>
      )}
    </div>
  );
}

function PartyForm({ party, onClose }: { party: Party | null; onClose: () => void }) {
  const { save, remove, entries, payments, adjustments } = useLedger();
  const { role } = useShop();
  const [id] = useState(() => party?.id ?? newId());
  const [side, setSide] = useState<"owed" | "advance">((party?.opening_balance ?? 0) < 0 ? "advance" : "owed");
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
    if (opening < 0) return setError("Minus na lagayein. Advance hai to “Client ka advance” dabayein.");
    setError(null);
    await run(() => save("parties", {
      id,
      name: text("party_name"),
      name_ur: text("party_urdu"),
      phone: text("party_phone"),
      address: text("party_place"),
      opening_balance: side === "advance" ? 0 - opening : opening,
      opening_date: text("opening_date"),
    }));
  }

  return (
    <form onSubmit={submit} onKeyDown={formKeys} autoComplete="off" className="card space-y-4">
      <h3 className="font-bold">{party ? `${party.name} ki maloomat` : "Naya client"}</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Client ka naam" ur="کلائنٹ کا نام" name="party_name" autoComplete="off" placeholder="Jaise: Ali Hotel" defaultValue={party?.name} autoFocus />
        <Field label="Phone" ur="فون" name="party_phone" autoComplete="off" type="tel" defaultValue={party?.phone} />
        <Field label="Pichla baqaya" ur="پچھلا بقایا" name="opening_balance" autoComplete="off" defaultValue={Math.abs(party?.opening_balance ?? 0) || ""} placeholder="0" />
        <Field label="Baqaya kis tareekh ka hai" ur="تاریخ" name="opening_date" type="date" defaultValue={party?.opening_date ?? today()} required />
        <Field label="Urdu naam (zaroori nahi)" ur="اردو نام" name="party_urdu" autoComplete="off" lang="ur" dir="rtl" defaultValue={party?.name_ur} />
        <Field label="Pata (zaroori nahi)" ur="پتہ" name="party_place" autoComplete="off" defaultValue={party?.address} />
      </div>
      <Choice
        label="Pichla baqaya kis taraf hai" value={side} onChange={setSide}
        options={[{ value: "owed", label: "Client se lena hai", ur: "لینا ہے" }, { value: "advance", label: "Client ka advance", ur: "ایڈوانس" }]}
      />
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
