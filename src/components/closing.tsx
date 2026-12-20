"use client";

import Link from "next/link";
import { useState } from "react";
import { formatMoney, totals, weekOf } from "@/lib/hisab";
import { useLedger } from "@/lib/ledger";
import { useShop } from "./app-gate";
import { billHref } from "./bill";
import { useDay } from "./shell";
import { DateBar, Money, Title } from "./ui";

export function Closing() {
  const { date, setDate } = useDay();
  const { shop } = useShop();
  const { parties, statementOf } = useLedger();
  const [query, setQuery] = useState("");
  const week = weekOf(date, shop.week_start);
  const rows = parties
    .map((party) => ({ party, s: statementOf(party.id, week.from, week.to) }))
    .filter(({ s }) => s.previous || s.goods || s.adjustments || s.received);
  const sum = totals(rows.map((r) => r.s.net));
  const q = query.trim().toLowerCase();
  const shown = rows.filter(({ party }) => party.name.toLowerCase().includes(q) || party.name_ur.includes(q));

  return (
    <div className="space-y-4">
      <Title icon="closing" ur="ہفتے کی کلوزنگ">Weekly Closing</Title>
      <DateBar date={date} onChange={setDate} range={week} />
      <dl className="grid grid-cols-2 gap-2">
        <div className="card">
          <dt className="text-sm text-muted">Clients se lena hai</dt>
          <dd><Money value={sum.receivable} className="text-xl" /></dd>
        </div>
        <div className="card">
          <dt className="text-sm text-muted">Clients ka advance</dt>
          <dd className="text-xl font-semibold tabular-nums text-advance">{formatMoney(sum.advance)}</dd>
        </div>
        <div className="col-span-2 flex items-baseline justify-between rounded-xl bg-brand p-4 text-white">
          <dt className="font-semibold">Mera kul baqaya</dt>
          <dd className="text-2xl font-bold tabular-nums">{formatMoney(sum.net)}</dd>
        </div>
      </dl>
      {rows.length === 0 ? <p className="card text-center text-muted">Is hafte tak koi hisab nahi.</p> : (
        <>
          <input className="field" type="search" aria-label="Client talash" placeholder="Client talash karein" value={query} onChange={(e) => setQuery(e.target.value)} />
          <ul className="space-y-2">
            {shown.map(({ party, s }) => (
              <li key={party.id} className="card space-y-3">
                <div className="flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-lg font-bold">{party.name}</p>
                    <p>{s.net < 0 ? "Advance" : "Baqi"}: <Money value={s.net} className="text-lg" /></p>
                  </div>
                  <Link className="btn" aria-label={`${party.name} ka bill`} href={billHref(party.id)}>Bill dekho</Link>
                </div>
                <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
                  <Figure label="Pichla baqaya" value={s.previous} />
                  <Figure label="Maal + kachra" value={s.goods} />
                  {s.adjustments !== 0 && <Figure label="Balance mein jama" value={s.adjustments} />}
                  <Figure label="Wasooli" value={s.received} />
                </dl>
              </li>
            ))}
          </ul>
          {shown.length === 0 && <p className="text-muted">Is naam ka koi client nahi mila.</p>}
        </>
      )}
    </div>
  );
}

const Figure = ({ label, value }: { label: string; value: number }) => (
  <div>
    <dt className="text-muted">{label}</dt>
    <dd className="text-base font-semibold tabular-nums">{formatMoney(value)}</dd>
  </div>
);
