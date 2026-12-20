"use client";

import Link from "next/link";
import { addDays, dayOf, formatDate, formatMoney, formatWeight, lineAmount, sumMoney, sumWeight, today, totals } from "@/lib/hisab";
import { useLedger } from "@/lib/ledger";
import { billHref } from "./bill";
import { PAGE_ICONS, type PageIcon } from "./icons";
import { Money, Title, Ur } from "./ui";
import { WeekChart } from "./week-chart";

const ACTIONS = [
  { href: "/maal", Icon: PAGE_ICONS.maal, label: "Items likho", ur: "آئٹم لکھیں" },
  { href: "/wasooli", Icon: PAGE_ICONS.wasooli, label: "Wasooli likho", ur: "وصولی لکھیں" },
  { href: "/bill", Icon: PAGE_ICONS.bill, label: "Bill banao", ur: "بل بنائیں" },
  { href: "/parties", Icon: PAGE_ICONS.parties, label: "Clients dekho", ur: "کلائنٹس دیکھیں" },
];

export function Dashboard() {
  const { parties, items, entries, payments, balanceOf } = useLedger();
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
  const paidToday = payments.filter((p) => p.payment_date === now).length;

  const name = (id: string) => parties.find((p) => p.id === id)?.name ?? "?";
  const recent = [
    ...entries.map((e) => ({
      id: e.id, at: e.created_at ?? "", date: e.entry_date, name: name(e.party_id), amount: lineAmount(e.weight, e.rate), Icon: PAGE_ICONS[e.kind],
      what: [e.kind === "maal" ? "Items" : "Spending", items.find((i) => i.id === e.item_id)?.name, `${formatWeight(e.weight)} kg`].filter(Boolean).join(" · "),
    })),
    ...payments.map((p) => ({ id: p.id, at: p.created_at ?? "", date: p.payment_date, name: name(p.party_id), amount: p.amount, Icon: PAGE_ICONS.wasooli, what: "Wasooli" })),
  ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 6);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <Title icon="home" ur="ڈیش بورڈ">Dashboard</Title>
        <p className="text-muted">{dayOf(now)[0]} · <Ur>{dayOf(now)[1]}</Ur> · <span className="tabular-nums">{formatDate(now)}</span></p>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {ACTIONS.map((a) => (
          <Link key={a.href} href={a.href} className="card flex flex-col items-center gap-1 text-center font-semibold hover:border-link">
            <a.Icon aria-hidden className="size-9 text-link" />
            {a.label}
            <Ur className="text-sm font-normal text-muted">{a.ur}</Ur>
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2 xl:grid-cols-5">
        <Link href="/closing" className="col-span-2 rounded-xl bg-brand p-4 text-white">
          <p className="text-sm">Clients se kul lena hai · <Ur>کل لینا ہے</Ur></p>
          <p className="text-3xl font-bold">{formatMoney(sum.receivable)}</p>
          <p className="text-sm">Clients ka advance: {formatMoney(sum.advance)}</p>
        </Link>
        <Stat page="maal" label="Aaj ke items" ur="آج کا مال" value={maal.amount} note={`${formatWeight(maal.weight)} kg`} />
        <Stat page="kachra" label="Aaj ki spending" ur="آج کا کچرا" value={kachra.amount} note={`${formatWeight(kachra.weight)} kg`} />
        <Stat page="wasooli" label="Aaj ki wasooli" ur="آج کی وصولی" value={days[6].received} note={`${paidToday} dafa paise mile`} wide />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card min-w-0 lg:col-span-2">
          <h3 className="mb-2 text-lg font-bold">Pichle 7 din · <Ur>پچھلے سات دن</Ur></h3>
          {days.some((d) => d.goods || d.received) ? <WeekChart days={days} /> : <p className="py-6 text-center text-muted">Pichle 7 din mein koi entry nahi. “Items likho” se shuru karein.</p>}
        </section>

        <section className="card min-w-0">
          <h3 className="mb-2 text-lg font-bold">Sab se zyada baqi · <Ur>زیادہ بقایا</Ur></h3>
          {owing.length === 0 ? <p className="text-muted">Kisi party se kuch lena nahi.</p> : (
            <ul className="divide-y divide-line">
              {owing.map(({ party, balance }) => (
                <li key={party.id}>
                  <Link href={billHref(party.id)} className="flex min-h-12 items-center justify-between gap-3 py-2">
                    <span className="min-w-0 truncate font-semibold">{party.name}</span>
                    <Money value={balance} className="text-lg" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card min-w-0">
          <h3 className="mb-2 text-lg font-bold">Aakhri entries · <Ur>آخری اندراجات</Ur></h3>
          {recent.length === 0 ? <p className="text-muted">Abhi koi entry nahi.</p> : (
            <ul className="divide-y divide-line">
              {recent.map((r) => (
                <li key={r.id} className="flex items-center gap-3 py-2">
                  <r.Icon aria-hidden className="size-6 shrink-0 text-link" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{r.name}</p>
                    <p className="truncate text-sm text-muted">{r.what} · {r.date === now ? "Aaj" : formatDate(r.date)}</p>
                  </div>
                  <span className="font-semibold tabular-nums">{formatMoney(r.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

const Stat = ({ page, label, ur, value, note, wide }: { page: PageIcon; label: string; ur: string; value: number; note: string; wide?: boolean }) => (
  <Link href={`/${page}`} className={`card min-w-0 hover:border-link ${wide ? "max-xl:col-span-2" : ""}`}>
    <p className="text-sm text-muted">{label} · <Ur>{ur}</Ur></p>
    <p className="text-2xl font-bold">{formatMoney(value)}</p>
    <p className="text-sm text-muted">{note}</p>
  </Link>
);
