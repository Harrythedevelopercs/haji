"use client";

import { Printer } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Fragment, useState } from "react";
import { dayOf, formatDate, formatMoney, formatWeight, fullPeriod, lineAmount, monthOf, sumMoney, sumWeight, today, weekOf } from "@/lib/hisab";
import { useLedger } from "@/lib/ledger";
import { useShop } from "./app-gate";
import { useDay } from "./shell";
import { Choice, Field, Logo, Title, Ur } from "./ui";

type Period = "week" | "month" | "all" | "custom";

export const billHref = (partyId: string) => `/bill?party=${partyId}`;

export function Bill() {
  const { date } = useDay();
  const router = useRouter();
  const partyId = useSearchParams().get("party");
  const { shop } = useShop();
  const ledger = useLedger();
  const [period, setPeriod] = useState<Period>("week");
  const [custom, setCustom] = useState(() => weekOf(date, shop.week_start));
  const party = ledger.parties.find((p) => p.id === partyId) ?? ledger.parties[0];
  if (!party) {
    return (
      <div className="space-y-4">
        <Title icon="bill" ur="بل">Bill</Title>
        <p className="card text-center text-muted">Abhi koi client nahi. Pehle items likhein, phir bill yahan banega.</p>
        <Link href="/maal" className="btn w-full">Items likho</Link>
      </div>
    );
  }

  const mine = <T extends { party_id: string }>(rows: T[]) => rows.filter((r) => r.party_id === party.id);
  const entries = mine(ledger.entries);
  const payments = mine(ledger.payments);
  const adjustments = mine(ledger.adjustments);

  const { from, to } = period === "week" ? weekOf(date, shop.week_start) : period === "month" ? monthOf(date) : period === "all" ? fullPeriod({ ...party, entries, payments, adjustments }, today()) : custom;
  const within = (d: string) => d >= from && d <= to;
  const goods = entries.filter((e) => within(e.entry_date));
  const days = [...new Set(goods.map((e) => e.entry_date))].sort();
  const paid = payments.filter((p) => within(p.payment_date)).sort((a, b) => a.payment_date.localeCompare(b.payment_date));
  const s = ledger.statementOf(party.id, from, to);
  const weight = (rows: typeof goods) => formatWeight(sumWeight(rows.map((e) => e.weight)));
  const amount = (rows: typeof goods) => formatMoney(sumMoney(rows.map((e) => lineAmount(e.weight, e.rate))));

  return (
    <div className="mx-auto max-w-3xl space-y-4 print:max-w-none">
      <div className="space-y-4 print:hidden">
        <Title icon="bill" ur="بل">Bill</Title>
        <div className="card space-y-4">
          <label className="block text-sm text-muted">
            <span className="mb-1 flex justify-between">Client <Ur>کلائنٹ</Ur></span>
            <select className="field text-text" value={party.id} onChange={(e) => router.replace(billHref(e.target.value))}>
              {ledger.parties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
          <Choice<Period>
            label="Kitne din ka bill" value={period}
            onChange={(p) => { if (p === "custom") setCustom({ from, to }); setPeriod(p); }}
            options={[
              { value: "week", label: "Hafta", ur: "ہفتہ" }, { value: "month", label: "Mahina", ur: "مہینہ" },
              { value: "all", label: "Sab", ur: "سب" }, { value: "custom", label: "Tareekh", ur: "تاریخ" },
            ]}
          />
          {period === "custom" && (
            <div className="grid grid-cols-2 gap-2">
              <Field label="Se" ur="سے" type="date" value={from} onChange={(e) => e.target.value && setCustom({ from: e.target.value, to: e.target.value > to ? e.target.value : to })} />
              <Field label="Tak" ur="تک" type="date" value={to} onChange={(e) => e.target.value && setCustom({ from: e.target.value < from ? e.target.value : from, to: e.target.value })} />
            </div>
          )}
          <button className="btn min-h-14 w-full text-lg" onClick={() => window.print()}><Printer aria-hidden className="mr-2 size-6" />Print / PDF</button>
        </div>
      </div>

      <article className="bill overflow-hidden rounded-xl border border-line bg-card text-text" aria-label={`${party.name} ka bill`}>
        <header className="flex items-center gap-3 bg-brand p-3 text-white">
          <Logo className="h-16" />
          <div className="min-w-0 flex-1">
          <p className="flex flex-wrap justify-between gap-x-4 text-xl font-bold"><span>{shop.name}</span><Ur>{shop.name_ur}</Ur></p>
          {(shop.tagline || shop.tagline_ur) && <p className="flex flex-wrap justify-between gap-x-4 text-sm"><span>{shop.tagline}</span><Ur>{shop.tagline_ur}</Ur></p>}
          {(shop.address || shop.phone) && <p className="text-sm">{[shop.address, shop.phone].filter(Boolean).join(" · ")}</p>}
          </div>
        </header>
        <div className="space-y-4 p-3 sm:p-4">
          <p className="flex flex-wrap justify-between gap-2">
            <span>Client: <b>{party.name}</b> <Ur>{party.name_ur}</Ur></span>
            <span className="tabular-nums">{formatDate(from)} se {formatDate(to)}</span>
          </p>
          {days.length === 0 ? <p className="text-muted">In dinon mein koi maal nahi.</p> : (
            <table className="w-full border-collapse text-sm tabular-nums">
              <thead>
                <tr className="border-b-2 border-line text-left">
                  <th className="py-2">Item <Ur className="block font-normal">آئٹم</Ur></th>
                  <th className="py-2 text-right">Wazan <Ur className="block font-normal">وزن</Ur></th>
                  <th className="py-2 text-right">Rate <Ur className="block font-normal">ریٹ</Ur></th>
                  <th className="py-2 text-right">Raqam <Ur className="block font-normal">رقم</Ur></th>
                </tr>
              </thead>
              <tbody>
                {days.map((d) => {
                  const rows = goods.filter((e) => e.entry_date === d).sort((a, b) => b.kind.localeCompare(a.kind));
                  return (
                    <Fragment key={d}>
                      <tr><th colSpan={4} className="pt-3 pb-1 text-left">{formatDate(d)} · {dayOf(d)[0]} · <Ur>{dayOf(d)[1]}</Ur></th></tr>
                      {rows.map((e) => (
                        <tr key={e.id} className="border-b border-line">
                          <td className="py-1.5">{ledger.items.find((i) => i.id === e.item_id)?.name ?? (e.kind === "maal" ? "Maal" : "")}{e.kind === "kachra" && " (kachra)"}</td>
                          <td className="py-1.5 text-right">{formatWeight(e.weight)}</td>
                          <td className="py-1.5 text-right">{formatMoney(e.rate)}</td>
                          <td className="py-1.5 text-right">{formatMoney(lineAmount(e.weight, e.rate))}</td>
                        </tr>
                      ))}
                      {rows.length > 1 && (
                        <tr className="border-b border-line font-semibold">
                          <td className="py-1.5">Din ka total</td><td className="text-right">{weight(rows)}</td><td /><td className="text-right">{amount(rows)}</td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
                <tr className="border-b-2 border-line text-base font-bold">
                  <td className="py-2">Kul maal</td><td className="text-right">{weight(goods)}</td><td /><td className="text-right">{amount(goods)}</td>
                </tr>
              </tbody>
            </table>
          )}
          {paid.length > 0 && (
            <section>
              <h3 className="font-bold">Wasooli · <Ur>وصولی</Ur></h3>
              <ul className="text-sm tabular-nums">
                {paid.map((p) => <li key={p.id} className="flex justify-between border-b border-line py-1.5"><span>{formatDate(p.payment_date)}{p.note && ` · ${p.note}`}</span><span>{formatMoney(p.amount)}</span></li>)}
              </ul>
            </section>
          )}
          <dl className="tabular-nums">
            <Line label="Pichla baqaya" ur="پچھلا بقایا" value={s.previous} />
            <Line label="Maal + kachra" ur="مال + کچرا" value={s.goods} />
            {s.adjustments !== 0 && <Line label="Balance mein jama" ur="بقایا جمع" value={s.adjustments} />}
            <Line label="Wasooli" ur="وصولی" value={-s.received} />
            <div className="flex items-baseline justify-between border-t-2 border-text pt-2 text-xl font-bold">
              <dt>{s.net < 0 ? "Advance" : "Baqi"} · <Ur>{s.net < 0 ? "ایڈوانس" : "باقی بقایا"}</Ur></dt>
              <dd>{formatMoney(Math.abs(s.net))}</dd>
            </div>
          </dl>
          <p className="flex justify-between pt-6 text-sm"><span>Shukriya · <Ur>شکریہ</Ur></span><span>Dastakhat: ____________</span></p>
        </div>
      </article>
    </div>
  );
}

const Line = ({ label, ur, value }: { label: string; ur: string; value: number }) => (
  <div className="flex justify-between py-1"><dt>{label} · <Ur>{ur}</Ur></dt><dd>{formatMoney(value || 0)}</dd></div>
);
