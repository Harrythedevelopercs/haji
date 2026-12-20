"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { fullPeriod, monthOf, today, weekOf } from "@/lib/hisab";
import { useLedger } from "@/lib/ledger";
import { useShop } from "./app-gate";
import { useDay } from "./shell";
import { Choice, Field, Logo, Ur } from "./ui";

export const billHref = (partyId: string) => `/bill?party=${partyId}`;
export const ledgerHref = (partyId: string) => `/ledger?party=${partyId}`;

type Period = "week" | "month" | "all" | "custom";

/** The client named in the address and the chosen dates, with the controls to change them. */
export function useClientPeriod(href: (partyId: string) => string, first: Period) {
  const { date } = useDay();
  const { shop } = useShop();
  const router = useRouter();
  const partyId = useSearchParams().get("party");
  const { parties, entries, payments, adjustments } = useLedger();
  const [period, setPeriod] = useState<Period>(first);
  const [custom, setCustom] = useState(() => weekOf(date, shop.week_start));
  const party = parties.find((p) => p.id === partyId) ?? parties[0];
  if (!party) return null;

  const mine = <T extends { party_id: string }>(rows: T[]) => rows.filter((r) => r.party_id === party.id);
  const book = { ...party, entries: mine(entries), payments: mine(payments), adjustments: mine(adjustments) };
  const { from, to } =
    period === "week" ? weekOf(date, shop.week_start) : period === "month" ? monthOf(date) : period === "all" ? fullPeriod(book, today()) : custom;

  return {
    party, book, from, to,
    controls: (
      <div className="card grid gap-3 lg:grid-cols-2">
        <label className="block text-sm text-muted">
          <span className="mb-1 flex justify-between">Client <Ur>کلائنٹ</Ur></span>
          <select className="field text-text" value={party.id} onChange={(e) => router.replace(href(e.target.value))}>
            {parties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <Choice<Period>
          label="Kitne din ka hisab" value={period}
          onChange={(p) => { if (p === "custom") setCustom({ from, to }); setPeriod(p); }}
          options={[
            { value: "week", label: "Hafta", ur: "ہفتہ" }, { value: "month", label: "Mahina", ur: "مہینہ" },
            { value: "all", label: "Sab", ur: "سب" }, { value: "custom", label: "Tareekh", ur: "تاریخ" },
          ]}
        />
        {period === "custom" && (
          <div className="grid grid-cols-2 gap-2 lg:col-span-2">
            <Field label="Se" ur="سے" type="date" value={from} onChange={(e) => e.target.value && setCustom({ from: e.target.value, to: e.target.value > to ? e.target.value : to })} />
            <Field label="Tak" ur="تک" type="date" value={to} onChange={(e) => e.target.value && setCustom({ from: e.target.value < from ? e.target.value : from, to: e.target.value })} />
          </div>
        )}
      </div>
    ),
  };
}

export function NoClients({ children }: { children: ReactNode }) {
  return (
    <div className="space-y-4">
      {children}
      <p className="text-muted">Abhi koi client nahi. Pehle items likhein, phir hisab yahan banega.</p>
      <Link href="/maal" className="btn w-full">Items likho</Link>
    </div>
  );
}

/** Shop name and logo on anything printed. */
export function ShopHeader() {
  const { shop } = useShop();
  return (
    <header className="flex items-center gap-3 bg-brand p-3 text-white">
      <Logo className="h-16" />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap justify-between gap-x-4 text-xl font-bold"><span>{shop.name}</span><Ur>{shop.name_ur}</Ur></p>
        {(shop.tagline || shop.tagline_ur) && <p className="flex flex-wrap justify-between gap-x-4 text-sm"><span>{shop.tagline}</span><Ur>{shop.tagline_ur}</Ur></p>}
        {(shop.address || shop.phone) && <p className="text-sm">{[shop.address, shop.phone].filter(Boolean).join(" · ")}</p>}
      </div>
    </header>
  );
}
