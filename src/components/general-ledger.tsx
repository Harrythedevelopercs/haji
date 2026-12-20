"use client";

import { Printer } from "lucide-react";
import { useMemo, useState } from "react";
import { flushSync } from "react-dom";
import { accountLines, buildBooks, report, type TrialLine } from "@/lib/general-ledger";
import { formatDate, formatMoney, monthOf, today } from "@/lib/hisab";
import { useLedger } from "@/lib/ledger";
import { ShopHeader } from "./statement-tools";
import { Choice, Field, Message, Title, Ur } from "./ui";

type Period = "month" | "year" | "custom";
type View = "ledger" | "trial" | "profit";
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const FIRST_ROWS = 200;

/** Balance with its side, as accountants write it. */
const drCr = (x: number) => (x ? `${formatMoney(Math.abs(x))} ${x > 0 ? "Dr" : "Cr"}` : "0");
const blankZero = (x: number) => (x ? formatMoney(x) : "");

export function GeneralLedger() {
  const { parties, items, entries, payments, adjustments, cashbook, cashbookReady } = useLedger();
  const [view, setView] = useState<View>("ledger");
  const [period, setPeriod] = useState<Period>("month");
  const [date, setDate] = useState(today);
  const [custom, setCustom] = useState(() => monthOf(today()));
  const [chosen, setAccount] = useState("all");
  const [showAll, setShowAll] = useState(false);

  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  const { from, to } = period === "month" ? monthOf(date) : period === "year" ? { from: `${year}-01-01`, to: `${year}-12-31` } : custom;
  const books = useMemo(
    () => buildBooks({ parties, items, entries, payments, adjustments, cashbook }),
    [parties, items, entries, payments, adjustments, cashbook],
  );
  const r = useMemo(() => report(books, from, to), [books, from, to]);
  const name = (id: string) => books.accounts.find((a) => a.id === id)?.name ?? id;
  const account = books.accounts.some((a) => a.id === chosen) ? chosen : "all";
  const label = period === "month" ? `${MONTHS[month - 1]} ${year}` : period === "year" ? `Saal ${year}` : `${formatDate(from)} se ${formatDate(to)}`;
  const cash = r.trial.find((l) => l.account.id === "cash");

  function step(by: number) {
    const m = period === "year" ? month - 1 + by * 12 : month - 1 + by;
    setDate(new Date(Date.UTC(year, m, 1)).toISOString().slice(0, 10));
  }
  function print() {
    flushSync(() => setShowAll(true)); // a printed ledger must have every line
    window.print();
  }

  return (
    <div className="space-y-4">
      <div className="space-y-4 print:hidden">
        <Title icon="general" ur="جنرل لیجر">General Ledger</Title>
        {!cashbookReady && <Message error>Kharcha abhi shamil nahi. Supabase SQL Editor mein 0003_cashbook.sql chalayein.</Message>}
        <div className="card space-y-3">
          <Choice<Period>
            label="Muddat" value={period}
            onChange={(p) => { if (p === "custom") setCustom({ from, to }); setPeriod(p); }}
            options={[{ value: "month", label: "Monthly", ur: "ماہانہ" }, { value: "year", label: "Yearly", ur: "سالانہ" }, { value: "custom", label: "Tareekh", ur: "تاریخ" }]}
          />
          {period === "custom" ? (
            <div className="grid grid-cols-2 gap-2">
              <Field label="Se" ur="سے" type="date" value={from} onChange={(e) => e.target.value && setCustom({ from: e.target.value, to: e.target.value > to ? e.target.value : to })} />
              <Field label="Tak" ur="تک" type="date" value={to} onChange={(e) => e.target.value && setCustom({ from: e.target.value < from ? e.target.value : from, to: e.target.value })} />
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button className="btn-outline" aria-label={period === "year" ? "Pichla saal" : "Pichla mahina"} onClick={() => step(-1)}>◀</button>
              <p className="flex-1 text-center text-lg font-bold">{label}</p>
              <button className="btn-outline" aria-label={period === "year" ? "Agla saal" : "Agla mahina"} onClick={() => step(1)}>▶</button>
            </div>
          )}
        </div>
        <Choice<View>
          label="Kya dekhna hai" value={view} onChange={setView}
          options={[{ value: "ledger", label: "Ledger", ur: "کھاتہ" }, { value: "trial", label: "Trial Balance", ur: "ٹرائل بیلنس" }, { value: "profit", label: "Nafa Nuqsan", ur: "نفع نقصان" }]}
        />
        {view === "ledger" && (
          <label className="block text-sm text-muted">
            <span className="mb-1 flex justify-between">Kaun sa khata <Ur>کون سا کھاتہ</Ur></span>
            <select className="field text-text" value={account} onChange={(e) => { setAccount(e.target.value); setShowAll(false); }}>
              <option value="all">Sab khate (poori dukan)</option>
              {books.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </label>
        )}
        <button className="btn w-full" onClick={print}><Printer aria-hidden className="mr-2 size-5" />Print / PDF</button>
        {cash && cash.closing < 0 && <Message error>Cash minus mein hai. Shuru ka cash “Daily Spending → Malik ne lagaya” mein likhein.</Message>}
      </div>

      <article className="bill border border-line bg-card" aria-label="General Ledger">
        <div className="hidden print:block"><ShopHeader /></div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 p-3">
          <h3 className="text-lg font-bold">{view === "trial" ? "Trial Balance" : view === "profit" ? "Nafa Nuqsan" : account === "all" ? "General Ledger" : name(account)}</h3>
          <p className="text-sm">{label}</p>
        </div>
        <div className="overflow-x-auto">
          {view === "trial" ? <Trial lines={r.trial} r={r} /> : view === "profit" ? <Profit r={r} /> : account === "all" ? (
            <Journal books={books} from={from} to={to} name={name} r={r} limit={showAll ? Infinity : FIRST_ROWS} onMore={() => setShowAll(true)} />
          ) : (
            <OneAccount
              lines={accountLines(books, account, r.trial.find((l) => l.account.id === account)?.opening ?? 0, from, to)}
              total={r.trial.find((l) => l.account.id === account)}
              from={from} name={name} limit={showAll ? Infinity : FIRST_ROWS} onMore={() => setShowAll(true)}
            />
          )}
        </div>
      </article>
    </div>
  );
}

type Report = ReturnType<typeof report>;
const Head = ({ children, ur, number, className = "" }: { children: string; ur: string; number?: boolean; className?: string }) => (
  <th className={`${number ? "n" : "text-left"} ${className}`}>{children} <Ur className="block font-normal">{ur}</Ur></th>
);
const More = ({ hidden, span, onMore }: { hidden: number; span: number; onMore: () => void }) => hidden > 0 && (
  <tr><td colSpan={span}><button className="btn-outline w-full" onClick={onMore}>Baqi {hidden} entries bhi dikhao</button></td></tr>
);

/** Every posting: the debited account, then the credited one set in. */
function Journal({ books, from, to, name, r, limit, onMore }: { books: ReturnType<typeof buildBooks>; from: string; to: string; name: (id: string) => string; r: Report; limit: number; onMore: () => void }) {
  const rows = books.postings.filter((p) => p.date >= from && p.date <= to);
  return (
    <table className="ledger">
      <thead><tr><Head ur="تاریخ">Tareekh</Head><Head ur="تفصیل">Khata aur tafseel</Head><Head ur="ڈیبٹ" number>Debit</Head><Head ur="کریڈٹ" number>Credit</Head></tr></thead>
      {rows.slice(0, limit).map((p) => (
        <tbody key={p.id}>
          <tr>
            <td rowSpan={2} className="align-top whitespace-nowrap">{formatDate(p.date).slice(0, 5)}<span className="max-sm:hidden">{formatDate(p.date).slice(5)}</span></td>
            <td><b>{name(p.debit)}</b><span className="block text-muted">{p.detail}</span></td>
            <td className="n">{formatMoney(p.amount / 100)}</td><td />
          </tr>
          <tr><td className="pl-6! sm:pl-10!">{name(p.credit)}</td><td /><td className="n">{formatMoney(p.amount / 100)}</td></tr>
        </tbody>
      ))}
      <tbody>
        {rows.length === 0 && <tr><td colSpan={4} className="py-6 text-center text-muted">In dinon mein koi entry nahi.</td></tr>}
        <More hidden={rows.length - limit} span={4} onMore={onMore} />
      </tbody>
      <tfoot>
        <tr><td colSpan={2}>Total ({rows.length} entries)</td><td className="n">{formatMoney(r.debit)}</td><td className="n">{formatMoney(r.credit)}</td></tr>
        <Balanced ok={r.debit === r.credit} span={4} />
      </tfoot>
    </table>
  );
}

const Balanced = ({ ok, span }: { ok: boolean; span: number }) => (
  <tr><td colSpan={span} className={ok ? "text-advance" : "text-owed"}>{ok ? "✓ Debit aur Credit barabar hain" : "Debit aur Credit barabar nahi. Is hisab par bharosa na karein."}</td></tr>
);

function OneAccount({ lines, total, from, name, limit, onMore }: { lines: ReturnType<typeof accountLines>; total?: TrialLine; from: string; name: (id: string) => string; limit: number; onMore: () => void }) {
  return (
    <table className="ledger">
      <thead><tr><Head ur="تاریخ">Tareekh</Head><Head ur="تفصیل">Tafseel</Head><Head ur="ڈیبٹ" number>Debit</Head><Head ur="کریڈٹ" number>Credit</Head><Head ur="بقایا" number>Balance</Head></tr></thead>
      <tbody>
        <tr className="font-semibold"><td className="whitespace-nowrap">{formatDate(from).slice(0, 5)}</td><td>Pichla balance</td><td /><td /><td className="n">{drCr(total?.opening ?? 0)}</td></tr>
        {lines.slice(0, limit).map((l) => (
          <tr key={l.id}>
            <td className="whitespace-nowrap">{formatDate(l.date).slice(0, 5)}<span className="max-sm:hidden">{formatDate(l.date).slice(5)}</span></td>
            <td>{l.detail}<span className="block text-muted">{name(l.other)}</span></td>
            <td className="n">{blankZero(l.debit)}</td><td className="n">{blankZero(l.credit)}</td><td className="n font-semibold">{drCr(l.balance)}</td>
          </tr>
        ))}
        <More hidden={lines.length - limit} span={5} onMore={onMore} />
      </tbody>
      <tfoot><tr><td colSpan={2}>Total</td><td className="n">{formatMoney(total?.debit ?? 0)}</td><td className="n">{formatMoney(total?.credit ?? 0)}</td><td className="n">{drCr(total?.closing ?? 0)}</td></tr></tfoot>
    </table>
  );
}

function Trial({ lines, r }: { lines: TrialLine[]; r: Report }) {
  const wide = "max-sm:hidden";
  return (
    <table className="ledger">
      <thead>
        <tr>
          <Head ur="کھاتہ">Khata</Head>
          <Head ur="شروع کا" number className={wide}>Shuru ka balance</Head><Head ur="اس مدت کا ڈیبٹ" number className={wide}>Is muddat ka Debit</Head><Head ur="اس مدت کا کریڈٹ" number className={wide}>Is muddat ka Credit</Head>
          <Head ur="ڈیبٹ" number>Debit balance</Head><Head ur="کریڈٹ" number>Credit balance</Head>
        </tr>
      </thead>
      <tbody>
        {lines.map((l) => (
          <tr key={l.account.id}>
            <td className="font-semibold">{l.account.name}</td>
            <td className={`n ${wide}`}>{drCr(l.opening)}</td><td className={`n ${wide}`}>{blankZero(l.debit)}</td><td className={`n ${wide}`}>{blankZero(l.credit)}</td>
            <td className="n">{blankZero(Math.max(l.closing, 0))}</td><td className="n">{blankZero(Math.max(-l.closing, 0))}</td>
          </tr>
        ))}
        {lines.length === 0 && <tr><td colSpan={6} className="text-muted">Abhi koi hisab nahi.</td></tr>}
      </tbody>
      <tfoot>
        <tr><td>Total</td><td className={wide} /><td className={`n ${wide}`}>{formatMoney(r.debit)}</td><td className={`n ${wide}`}>{formatMoney(r.credit)}</td><td className="n">{formatMoney(r.closingDebit)}</td><td className="n">{formatMoney(r.closingCredit)}</td></tr>
        <Balanced ok={r.closingDebit === r.closingCredit && r.debit === r.credit} span={6} />
      </tfoot>
    </table>
  );
}

function Profit({ r }: { r: Report }) {
  const of = (type: string) => r.trial.filter((l) => l.account.type === type);
  const row = (l: TrialLine, value: number) => <tr key={l.account.id}><td>{l.account.name}</td><td className="n">{formatMoney(value)}</td></tr>;
  return (
    <>
      <table className="ledger">
        <thead><tr><Head ur="تفصیل">Tafseel</Head><Head ur="رقم" number>Raqam</Head></tr></thead>
        <tbody>
          {of("income").map((l) => row(l, l.credit - l.debit))}
          <tr className="bg-bg font-bold"><td>Kul bikri (Income)</td><td className="n">{formatMoney(r.income)}</td></tr>
          {of("expense").map((l) => row(l, l.debit - l.credit))}
          <tr className="bg-bg font-bold"><td>Kul kharcha (Expenses)</td><td className="n">{formatMoney(r.expense)}</td></tr>
        </tbody>
        <tfoot><tr className="text-base"><td>{r.profit < 0 ? "Nuqsan (Loss)" : "Nafa (Profit)"}</td><td className={`n ${r.profit < 0 ? "text-owed" : "text-advance"}`}>{formatMoney(Math.abs(r.profit))}</td></tr></tfoot>
      </table>
      <h4 className="p-3 pt-6 font-bold">Dukan ki haisiyat (Balance Sheet) · aakhri din tak</h4>
      <table className="ledger">
        <tbody>
          {of("asset").map((l) => row(l, l.closing))}
          <tr className="bg-bg font-bold"><td>Dukan ke paas kul (Assets)</td><td className="n">{formatMoney(r.assets)}</td></tr>
          {of("equity").map((l) => row(l, -l.closing || 0))}
          <tr><td>Is saal ka nafa (Profit)</td><td className="n">{formatMoney(r.yearProfit)}</td></tr>
          <tr className="bg-bg font-bold"><td>Malik ka hissa (Equity)</td><td className="n">{formatMoney(r.equity)}</td></tr>
        </tbody>
        <tfoot><Balanced ok={r.assets === r.equity} span={2} /></tfoot>
      </table>
      <p className="p-3 text-sm text-muted">Bikri us din ginti hai jis din maal diya, chahe paise baad mein aayein. Bacha hua stock aur supplier ka udhaar is mein shamil nahi.</p>
    </>
  );
}
