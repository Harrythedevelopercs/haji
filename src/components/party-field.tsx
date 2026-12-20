"use client";

import { useState } from "react";
import { sameName, today } from "@/lib/hisab";
import { newId, useLedger } from "@/lib/ledger";
import { Field, hasMouse, Money } from "./ui";

/** Party name box. Unknown names are only created after a clear yes, so typos do not become parties. */
export function usePartyField(initialId?: string) {
  const { parties, save, balanceOf } = useLedger();
  const [name, setName] = useState(() => parties.find((p) => p.id === initialId)?.name ?? "");
  const [asking, setAsking] = useState(false);
  const [focus] = useState(hasMouse);
  const party = parties.find((p) => sameName(p.name, name));

  return {
    party,
    name,
    /** True when the form must wait for the user to confirm a new party. */
    needsConfirm() {
      if (party || !name.trim()) return false;
      setAsking(true);
      return true;
    },
    async create() {
      const row = { id: newId(), name: name.trim(), name_ur: "", phone: "", address: "", opening_balance: 0, opening_date: today() };
      const error = await save("parties", row);
      if (!error) setAsking(false);
      return { id: row.id, error };
    },
    field: (
      <div>
        <Field
          label="Client ka naam" ur="کلائنٹ کا نام" name="party" autoComplete="off" placeholder="Naam likhein" autoFocus={focus}
          value={name} options={parties.map((p) => p.name)}
          onChange={(e) => { setName(e.target.value); setAsking(false); }}
        />
        {party && <p className="mt-1 text-sm text-muted">Baqi balance: <Money value={balanceOf(party.id)} /></p>}
      </div>
    ),
    confirm: (onYes: () => void, busy: boolean) => asking && (
      <div role="alert" className="space-y-3 rounded-lg border-2 border-brand p-3">
        <p className="font-semibold">“{name.trim()}” pehle se nahi hai. Naya client banayein?</p>
        <div className="flex gap-2">
          <button type="button" className="btn flex-1" disabled={busy} onClick={onYes}>Haan, banao</button>
          <button type="button" className="btn-outline flex-1" onClick={() => setAsking(false)}>Nahi, naam theek karna hai</button>
        </div>
      </div>
    ),
  };
}
