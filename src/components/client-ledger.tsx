"use client";

import { Printer } from "lucide-react";
import Link from "next/link";
import { dayOf, formatDate, formatMoney, formatWeight, ledgerLines, type LedgerLine } from "@/lib/hisab";
import { useLedger } from "@/lib/ledger";
import { billHref, ledgerHref, NoClients, ShopHeader, useClientPeriod } from "./statement-tools";
import { Money, Title, Ur } from "./ui";

/** One client's khata: every line with udhaar, jama and the running balance. */
export function ClientLedger() {
  const { items } = useLedger();
  const view = useClientPeriod(ledgerHref, "month");
  const title = <Title icon="ledger" ur="کھاتہ">Client Ledger</Title>;
  if (!view) return <NoClients>{title}</NoClients>;
  const { party, book, from, to, controls } = view;
  const khata = ledgerLines(book, from, to);

  function describe(l: LedgerLine) {
    if (l.type === "payment") return ["Wasooli", l.row.method === "cash" ? "Cash" : l.row.method === "bank" ? "Bank" : "Online", l.row.note].filter(Boolean).join(" · ");
    if (l.type === "adjustment") return ["Purana baqaya", l.row.reason].filter(Boolean).join(" · ");
    const item = items.find((i) => i.id === l.row.item_id)?.name;
    const name = l.row.kind === "kachra" ? ["Kachra", item].filter(Boolean).join(" · ") : item ?? "Maal";
    return l.row.weight < 0 ? `${name} (wapas)` : name;
  }

  return (
    <div className="space-y-4">
      <div className="space-y-4 print:hidden">
        {title}
        {controls}
        <div className="flex gap-2">
          <button className="btn flex-1" onClick={() => window.print()}><Printer aria-hidden className="mr-2 size-5" />Print / PDF</button>
          <Link href={billHref(party.id)} className="btn-outline">Bill dekho</Link>
        </div>
      </div>

      <article className="bill border border-line bg-card" aria-label={`${party.name} ka khata`}>
        <div className="hidden print:block"><ShopHeader /></div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 p-3">
          <h3 className="text-lg font-bold">{party.name} <Ur>{party.name_ur}</Ur></h3>
          <p className="text-sm tabular-nums">{formatDate(from)} se {formatDate(to)}</p>
        </div>
        <div className="overflow-x-auto">
          <table className="ledger">
            <thead>
              <tr>
                <th className="text-left">Tareekh <Ur className="block font-normal">تاریخ</Ur></th>
                <th className="text-left">Tafseel <Ur className="block font-normal">تفصیل</Ur></th>
                <th className="n max-sm:hidden">Wazan <Ur className="block font-normal">وزن</Ur></th>
                <th className="n max-sm:hidden">Rate <Ur className="block font-normal">ریٹ</Ur></th>
                <th className="n">Udhaar <span className="font-normal max-sm:hidden">(Debit)</span> <Ur className="block font-normal">ادھار</Ur></th>
                <th className="n">Jama <span className="font-normal max-sm:hidden">(Credit)</span> <Ur className="block font-normal">جمع</Ur></th>
                <th className="n">Baqi <Ur className="block font-normal">بقایا</Ur></th>
              </tr>
            </thead>
            <tbody>
              <tr className="font-semibold">
                <td className="whitespace-nowrap">{formatDate(from).slice(0, 5)}<span className="max-sm:hidden">{formatDate(from).slice(5)}</span></td>
                <td>Pichla baqaya</td>
                <td className="max-sm:hidden" /><td className="max-sm:hidden" /><td /><td />
                <td className="n"><Money value={khata.opening} /></td>
              </tr>
              {khata.lines.map((l) => (
                <tr key={l.row.id}>
                  <td className="whitespace-nowrap">
                    {formatDate(l.date).slice(0, 5)}<span className="max-sm:hidden">{formatDate(l.date).slice(5)} · {dayOf(l.date)[0]}</span>
                  </td>
                  <td>
                    {describe(l)}
                    {l.type === "goods" && <span className="block text-muted sm:hidden">{formatWeight(l.row.weight)} × {formatMoney(l.row.rate)}</span>}
                  </td>
                  <td className="n max-sm:hidden">{l.type === "goods" && formatWeight(l.row.weight)}</td>
                  <td className="n max-sm:hidden">{l.type === "goods" && formatMoney(l.row.rate)}</td>
                  <td className="n">{l.debit !== 0 && formatMoney(l.debit)}</td>
                  <td className="n">{l.credit !== 0 && formatMoney(l.credit)}</td>
                  <td className="n"><Money value={l.balance} /></td>
                </tr>
              ))}
              {khata.lines.length === 0 && <tr><td colSpan={7} className="text-center text-muted">In dinon mein koi entry nahi.</td></tr>}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={2}>Total</td>
                <td className="max-sm:hidden" /><td className="max-sm:hidden" />
                <td className="n">{formatMoney(khata.debit)}</td>
                <td className="n">{formatMoney(khata.credit)}</td>
                <td className="n"><Money value={khata.closing} /></td>
              </tr>
            </tfoot>
          </table>
        </div>
        <p className="flex justify-between gap-3 p-3 text-lg font-bold">
          <span>{khata.closing < 0 ? "Client ka advance" : "Client se lena hai"}</span>
          <span className="tabular-nums">{formatMoney(Math.abs(khata.closing))}</span>
        </p>
      </article>
      <p className="text-sm text-muted print:hidden">Udhaar = client ke zimme likha. Jama = client se aaya. Advance = client ne zyada paise diye hue hain.</p>
    </div>
  );
}
