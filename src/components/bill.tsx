"use client";

import { Printer } from "lucide-react";
import Link from "next/link";
import { Fragment } from "react";
import { dayOf, formatDate, formatMoney, formatWeight, lineAmount, statement, sumMoney, sumWeight } from "@/lib/hisab";
import { useLedger } from "@/lib/ledger";
import { billHref, ledgerHref, NoClients, ShopHeader, useClientPeriod } from "./statement-tools";
import { Title, Ur } from "./ui";

export function Bill() {
  const ledger = useLedger();
  const view = useClientPeriod(billHref, "week");
  const title = <Title icon="bill" ur="بل">Bill</Title>;
  if (!view) return <NoClients>{title}</NoClients>;
  const { party, book, from, to, controls } = view;
  const { entries, payments } = book;
  const within = (d: string) => d >= from && d <= to;
  const goods = entries.filter((e) => within(e.entry_date));
  const days = [...new Set(goods.map((e) => e.entry_date))].sort();
  const paid = payments.filter((p) => within(p.payment_date)).sort((a, b) => a.payment_date.localeCompare(b.payment_date));
  const s = statement(book, from, to);
  const weight = (rows: typeof goods) => formatWeight(sumWeight(rows.map((e) => e.weight)));
  const amount = (rows: typeof goods) => formatMoney(sumMoney(rows.map((e) => lineAmount(e.weight, e.rate))));

  return (
    <div className="mx-auto max-w-3xl space-y-4 print:max-w-none">
      <div className="space-y-4 print:hidden">
        {title}
        {controls}
        <div className="flex gap-2">
          <button className="btn flex-1" onClick={() => window.print()}><Printer aria-hidden className="mr-2 size-5" />Print / PDF</button>
          <Link href={ledgerHref(party.id)} className="btn-outline">Khata dekho</Link>
        </div>
      </div>

      <article className="bill border border-line bg-card text-text" aria-label={`${party.name} ka bill`}>
        <ShopHeader />
        <div className="space-y-4 p-3 sm:p-4">
          <p className="flex flex-wrap justify-between gap-2">
            <span>Client: <b>{party.name}</b> <Ur>{party.name_ur}</Ur></span>
            <span className="tabular-nums">{formatDate(from)} se {formatDate(to)}</span>
          </p>
          {days.length === 0 ? <p className="text-muted">In dinon mein koi maal nahi.</p> : (
            <table className="ledger">
              <thead>
                <tr className="text-left">
                  <th>Item <Ur className="block font-normal">آئٹم</Ur></th>
                  <th className="n">Wazan <Ur className="block font-normal">وزن</Ur></th>
                  <th className="n">Rate <Ur className="block font-normal">ریٹ</Ur></th>
                  <th className="n">Raqam <Ur className="block font-normal">رقم</Ur></th>
                </tr>
              </thead>
              <tbody>
                {days.map((d) => {
                  const rows = goods.filter((e) => e.entry_date === d).sort((a, b) => b.kind.localeCompare(a.kind));
                  return (
                    <Fragment key={d}>
                      <tr><th colSpan={4} className="bg-bg text-left">{formatDate(d)} · {dayOf(d)[0]} · <Ur>{dayOf(d)[1]}</Ur></th></tr>
                      {rows.map((e) => (
                        <tr key={e.id}>
                          <td>{ledger.items.find((i) => i.id === e.item_id)?.name ?? (e.kind === "maal" ? "Maal" : "")}{e.kind === "kachra" && " (kachra)"}</td>
                          <td className="n">{formatWeight(e.weight)}</td>
                          <td className="n">{formatMoney(e.rate)}</td>
                          <td className="n">{formatMoney(lineAmount(e.weight, e.rate))}</td>
                        </tr>
                      ))}
                      {rows.length > 1 && (
                        <tr className="font-semibold">
                          <td>Din ka total</td><td className="n">{weight(rows)}</td><td /><td className="n">{amount(rows)}</td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
                <tr className="bg-bg font-bold">
                  <td>Kul maal</td><td className="n">{weight(goods)}</td><td /><td className="n">{amount(goods)}</td>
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
            {s.previous < 0
              ? <Line label="Pichla advance" ur="پچھلا ایڈوانس" value={-s.previous} />
              : <Line label="Pichla baqaya" ur="پچھلا بقایا" value={s.previous} />}
            <Line label="Maal + kachra" ur="مال + کچرا" value={s.goods} />
            {s.adjustments > 0 && <Line label="Purana baqaya joda" ur="بقایا میں اضافہ" value={s.adjustments} />}
            {s.adjustments < 0 && <Line label="Purana advance joda" ur="ایڈوانس میں اضافہ" value={-s.adjustments} />}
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
