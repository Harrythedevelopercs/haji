"use client";

import Link from "next/link";
import { useState } from "react";
import { formatMoney, sumMoney, totals, weekOf } from "@/lib/hisab";
import { useLedger } from "@/lib/ledger";
import { useShop } from "./app-gate";
import { useDay } from "./shell";
import { billHref, ledgerHref } from "./statement-tools";
import { DateBar, Money, Title, Ur } from "./ui";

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
  const total = (key: keyof (typeof rows)[number]["s"]) => sumMoney(rows.map((r) => r.s[key]));
  const hasAdjustments = rows.some((r) => r.s.adjustments);
  const q = query.trim().toLowerCase();
  const shown = rows.filter(({ party }) => party.name.toLowerCase().includes(q) || party.name_ur.includes(q));

  return (
    <div className="space-y-4">
      <Title icon="closing" ur="ہفتے کی کلوزنگ">Weekly Closing</Title>
      <DateBar date={date} onChange={setDate} range={week} />
      {rows.length === 0 ? <p className="text-center text-muted">Is hafte tak koi hisab nahi.</p> : (
        <>
          <input className="field print:hidden" type="search" aria-label="Client talash" placeholder="Client talash karein" value={query} onChange={(e) => setQuery(e.target.value)} />
          <div className="overflow-x-auto">
            <table className="ledger">
              <thead>
                <tr>
                  <th className="text-left">Client <Ur className="block font-normal">کلائنٹ</Ur></th>
                  <th className="n">Pichla <Ur className="block font-normal">پچھلا بقایا</Ur></th>
                  <th className="n">Maal <span className="max-sm:hidden">+ kachra</span> <Ur className="block font-normal">مال + کچرا</Ur></th>
                  {hasAdjustments && <th className="n">Joda <Ur className="block font-normal">بقایا میں اضافہ</Ur></th>}
                  <th className="n">Wasooli <Ur className="block font-normal">وصولی</Ur></th>
                  <th className="n">Baqi <Ur className="block font-normal">باقی بقایا</Ur></th>
                  <th className="max-sm:hidden print:hidden"><span className="sr-only">Bill</span></th>
                </tr>
              </thead>
              <tbody>
                {shown.map(({ party, s }) => (
                  <tr key={party.id}>
                    <td className="font-semibold"><Link href={ledgerHref(party.id)} className="block text-link underline underline-offset-2">{party.name}</Link></td>
                    <td className="n"><Money plain value={s.previous} /></td>
                    <td className="n">{formatMoney(s.goods)}</td>
                    {hasAdjustments && <td className="n"><Money plain value={s.adjustments} /></td>}
                    <td className="n">{formatMoney(s.received)}</td>
                    <td className="n"><Money value={s.net} /></td>
                    <td className="n max-sm:hidden print:hidden"><Link href={billHref(party.id)} aria-label={`${party.name} ka bill`} className="text-link underline underline-offset-2">Bill</Link></td>
                  </tr>
                ))}
                {shown.length === 0 && <tr><td colSpan={7} className="text-muted">Is naam ka koi client nahi mila.</td></tr>}
              </tbody>
              <tfoot>
                <tr>
                  <td>Total{q && " (sab)"}</td>
                  <td className="n"><Money plain value={total("previous")} /></td>
                  <td className="n">{formatMoney(total("goods"))}</td>
                  {hasAdjustments && <td className="n"><Money plain value={total("adjustments")} /></td>}
                  <td className="n">{formatMoney(total("received"))}</td>
                  <td className="n"><Money plain value={total("net")} /></td>
                  <td className="max-sm:hidden print:hidden" />
                </tr>
              </tfoot>
            </table>
          </div>
          <table className="ledger">
            <tbody>
              <tr><td>Clients se lena hai · <Ur>کل لینا ہے</Ur></td><td className="n"><Money value={sum.receivable} /></td></tr>
              <tr><td>Clients ka advance · <Ur>کل دینا ہے</Ur></td><td className="n">{formatMoney(sum.advance)}</td></tr>
            </tbody>
            <tfoot><tr><td>{sum.net < 0 ? <>Mujhe kul dena hai · <Ur>مجھے کل دینا ہے</Ur></> : <>Mera kul baqaya · <Ur>میرا کل بقایا</Ur></>}</td><td className="n text-lg">{formatMoney(Math.abs(sum.net))}</td></tr></tfoot>
          </table>
        </>
      )}
    </div>
  );
}
