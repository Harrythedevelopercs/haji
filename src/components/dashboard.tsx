"use client";

import Link from "next/link";
import { addDays, dayOf, formatDate, formatMoney, formatWeight, lineAmount, sumMoney, sumWeight, today, totals } from "@/lib/hisab";
import { useLedger } from "@/lib/ledger";
import { ledgerHref } from "./statement-tools";
import { PAGE_ICONS } from "./icons";
import { Money, Title, Ur } from "./ui";
import { WeekChart } from "./week-chart";

const ACTIONS = [
  { href: "/maal", Icon: PAGE_ICONS.maal, label: "Items likho" },
  { href: "/wasooli", Icon: PAGE_ICONS.wasooli, label: "Wasooli likho" },
  { href: "/bill", Icon: PAGE_ICONS.bill, label: "Bill banao" },
  { href: "/spending", Icon: PAGE_ICONS.spending, label: "Kharcha likho" },
  { href: "/parties", Icon: PAGE_ICONS.parties, label: "Clients dekho" },
  { href: "/general-ledger", Icon: PAGE_ICONS.general, label: "General Ledger" },
];

const LINK = "font-semibold text-link underline underline-offset-2";

export function Dashboard() {
  const { parties, items, entries, payments, cashbook, balanceOf } = useLedger();
  const now = today();
  const balances = parties.map((party) => ({ party, balance: balanceOf(party.id) }));
  const sum = totals(balances.map((b) => b.balance));
  const owing = balances.filter((b) => b.balance > 0).sort((a, b) => b.balance - a.balance).slice(0, 5);

  const days = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(now, i - 6);
    return {
      date,
      goods: sumMoney(entries.filter((e) => e.entry_date === date).map((e) => lineAmount(e.weight, e.rate))),
      received: sumMoney(payments.filter((p) => p.payment_date === date).map((p) => p.amount)),
    };
  });
  const todays = (kind: string) => {
    const rows = entries.filter((e) => e.kind === kind && e.entry_date === now);
    return { amount: sumMoney(rows.map((e) => lineAmount(e.weight, e.rate))), weight: sumWeight(rows.map((e) => e.weight)) };
  };
  const maal = todays("maal");
  const kachra = todays("kachra");

  const spentToday = sumMoney(cashbook.filter((c) => c.type === "expense" && c.entry_date === now).map((c) => c.amount));

  const name = (id: string) => parties.find((p) => p.id === id)?.name ?? "?";
  const recent = [
    ...entries.map((e) => ({
      id: e.id, at: e.created_at ?? "", date: e.entry_date, name: name(e.party_id), amount: lineAmount(e.weight, e.rate), 
      what: [e.kind === "maal" ? "Maal" : "Kachra", items.find((i) => i.id === e.item_id)?.name, `${formatWeight(e.weight)} kg`].filter(Boolean).join(" · "),
    })),
    ...payments.map((p) => ({ id: p.id, at: p.created_at ?? "", date: p.payment_date, name: name(p.party_id), amount: p.amount, what: "Wasooli" })),
    ...cashbook.map((c) => ({
      id: c.id, at: c.created_at ?? "", date: c.entry_date, name: "Dukan", amount: c.amount,
      what: c.type === "expense" ? `Kharcha · ${c.category}` : c.type === "drawing" ? "Malik ne nikala" : "Malik ne lagaya",
    })),
  ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 6);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <Title icon="home" ur="ڈیش بورڈ">Dashboard</Title>
        <p className="text-muted">{dayOf(now)[0]} · <Ur>{dayOf(now)[1]}</Ur> · <span className="tabular-nums">{formatDate(now)}</span></p>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {ACTIONS.map((a) => (
          <Link key={a.href} href={a.href} className="btn min-h-12 gap-2"><a.Icon aria-hidden className="size-5 shrink-0" />{a.label}</Link>
        ))}
      </div>

      <table className="ledger">
        <thead><tr><th className="text-left">Aaj ka hisab <Ur className="block font-normal">آج کا حساب</Ur></th><th className="n">Wazan <Ur className="block font-normal">وزن</Ur></th><th className="n">Raqam <Ur className="block font-normal">رقم</Ur></th></tr></thead>
        <tbody>
          <tr><td><Link href="/maal" className={LINK}>Maal</Link></td><td className="n">{formatWeight(maal.weight)}</td><td className="n font-semibold">{formatMoney(maal.amount)}</td></tr>
          <tr><td><Link href="/maal" className={LINK}>Kachra</Link></td><td className="n">{formatWeight(kachra.weight)}</td><td className="n font-semibold">{formatMoney(kachra.amount)}</td></tr>
          <tr><td><Link href="/wasooli" className={LINK}>Wasooli</Link></td><td /><td className="n font-semibold">{formatMoney(days[6].received)}</td></tr>
          <tr><td><Link href="/spending" className={LINK}>Kharcha</Link></td><td /><td className="n font-semibold">{formatMoney(spentToday)}</td></tr>
        </tbody>
        <tfoot>
          <tr><td colSpan={2}>Clients se kul lena hai · <Ur>کل لینا ہے</Ur></td><td className="n text-lg"><Money value={sum.receivable} /></td></tr>
          <tr><td colSpan={2}>Clients ka advance · <Ur>کل دینا ہے</Ur></td><td className="n">{formatMoney(sum.advance)}</td></tr>
        </tfoot>
      </table>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="min-w-0">
          <h3 className="mb-2 text-lg font-bold">Sab se zyada baqi · <Ur>زیادہ بقایا</Ur></h3>
          <table className="ledger">
            <thead><tr><th className="text-left">Client</th><th className="n">Baqi</th></tr></thead>
            <tbody>
              {owing.map(({ party, balance }) => <tr key={party.id}><td><Link href={ledgerHref(party.id)} className={LINK}>{party.name}</Link></td><td className="n"><Money value={balance} /></td></tr>)}
              {owing.length === 0 && <tr><td colSpan={2} className="text-muted">Kisi client se kuch lena nahi.</td></tr>}
            </tbody>
          </table>
        </section>

        <section className="min-w-0">
          <h3 className="mb-2 text-lg font-bold">Aakhri entries · <Ur>آخری اندراجات</Ur></h3>
          <table className="ledger">
            <thead><tr><th className="text-left">Tareekh</th><th className="text-left">Client</th><th className="text-left">Tafseel</th><th className="n">Raqam</th></tr></thead>
            <tbody>
              {recent.map((r) => <tr key={r.id}><td className="whitespace-nowrap">{r.date === now ? "Aaj" : formatDate(r.date).slice(0, 5)}</td><td className="font-semibold">{r.name}</td><td>{r.what}</td><td className="n">{formatMoney(r.amount)}</td></tr>)}
              {recent.length === 0 && <tr><td colSpan={4} className="text-muted">Abhi koi entry nahi.</td></tr>}
            </tbody>
          </table>
        </section>
      </div>

      <section>
        <h3 className="mb-2 text-lg font-bold">Pichle 7 din · <Ur>پچھلے سات دن</Ur></h3>
        {days.some((d) => d.goods || d.received) ? <WeekChart days={days} /> : <p className="text-muted">Pichle 7 din mein koi entry nahi. “Items likho” se shuru karein.</p>}
      </section>
    </div>
  );
}
