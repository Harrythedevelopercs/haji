"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { today } from "@/lib/hisab";
import { LedgerProvider } from "@/lib/ledger";
import { useShop } from "./app-gate";
import { PAGE_ICONS } from "./icons";
import { Logo, Ur } from "./ui";

const PAGES = [
  { href: "/", Icon: PAGE_ICONS.home, label: "Home", ur: "ہوم" },
  { href: "/maal", Icon: PAGE_ICONS.maal, label: "Items", long: "Daily Items", ur: "مال" },
  { href: "/spending", Icon: PAGE_ICONS.spending, label: "Spending", long: "Daily Spending", ur: "خرچہ" },
  { href: "/wasooli", Icon: PAGE_ICONS.wasooli, label: "Receivable", long: "Account Receivable", ur: "وصولی" },
  { href: "/closing", Icon: PAGE_ICONS.closing, label: "Closing", long: "Weekly Closing", ur: "کلوزنگ" },
  { href: "/bill", Icon: PAGE_ICONS.bill, label: "Bill", ur: "بل" },
  { href: "/ledger", Icon: PAGE_ICONS.ledger, label: "Ledger", long: "Client Ledger", ur: "کھاتہ" },
  { href: "/general-ledger", Icon: PAGE_ICONS.general, label: "General", long: "General Ledger", ur: "جنرل لیجر" },
  { href: "/parties", Icon: PAGE_ICONS.parties, label: "Clients", ur: "کلائنٹس" },
  { href: "/settings", Icon: PAGE_ICONS.settings, label: "Settings", ur: "سیٹنگز" },
];
// Six fit on a phone. Bill, General Ledger and Clients are on Home, and Settings is in the header.
const PHONE_PAGES = PAGES.filter((p) => !["/bill", "/general-ledger", "/parties", "/settings"].includes(p.href));

const DayContext = createContext<{ date: string; setDate: (d: string) => void } | null>(null);

/** The chosen day, shared so it stays the same when moving between pages. */
export function useDay() {
  const value = useContext(DayContext);
  if (!value) throw new Error("useDay must be used inside Shell");
  return value;
}

/** Header, menu and loaded ledger around every page. */
export function Shell({ children }: { children: ReactNode }) {
  const { shop } = useShop();
  const router = useRouter();
  const path = usePathname().replace(/(.)\/$/, "$1");
  const [date, setDate] = useState(today);
  const current = (href: string) => (path === href ? "page" : undefined);

  useEffect(() => {
    // Alt + 1 is Daily Items, as in the old dashboard; Alt + 0 is Home.
    // On a Mac, Alt changes the typed character, so use the key position.
    const keys = (e: KeyboardEvent) => {
      const digit = /^Digit([0-9])$/.exec(e.code)?.[1];
      if (!e.altKey || !digit) return;
      e.preventDefault();
      router.push(PAGES[Number(digit)].href);
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, [router]);

  return (
    <div className="pb-28 lg:pb-8 print:pb-0">
      <header className="bg-brand pt-[env(safe-area-inset-top)] text-white print:hidden">
        <div className="flex items-center gap-3 px-4 py-2">
          <Link href="/" aria-label="Home"><Logo className="h-11 lg:h-12" /></Link>
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-bold">{shop.name}</p>
            {shop.name_ur && <p lang="ur" dir="rtl" className="truncate text-left text-sm">{shop.name_ur}</p>}
          </div>
          <Link href="/settings" aria-label="Settings" aria-current={current("/settings")} className="flex size-11 items-center justify-center rounded-lg bg-white/20 lg:hidden"><PAGE_ICONS.settings aria-hidden className="size-6" /></Link>
        </div>
        <div className="h-1.5 bg-linear-to-r from-[#1f7a4d] via-[#f4b400] to-[#1f7a4d]" />
      </header>

      <div className="mx-auto flex max-w-7xl print:block print:max-w-none">
        <nav aria-label="Menu" className="sticky top-0 w-60 shrink-0 space-y-1 self-start p-4 pr-0 max-lg:hidden print:hidden">
          {PAGES.map((p) => (
            <Link
              key={p.href} href={p.href} aria-current={current(p.href)}
              className="flex min-h-10 items-center gap-2.5 rounded-lg px-3 text-sm font-semibold hover:bg-card aria-[current=page]:bg-brand aria-[current=page]:text-white"
            >
              <p.Icon aria-hidden className="size-5 shrink-0" />
              <span className="flex-1">{p.long ?? p.label}</span>
              <Ur className="text-xs font-normal">{p.ur}</Ur>
            </Link>
          ))}
        </nav>
        <main className="min-w-0 flex-1 p-4 print:p-0">
          <DayContext value={{ date, setDate }}>
            <LedgerProvider key={shop.id} shopId={shop.id}>{children}</LedgerProvider>
          </DayContext>
        </main>
      </div>

      <nav aria-label="Menu" className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-6 border-t border-line bg-card pb-[env(safe-area-inset-bottom)] lg:hidden print:hidden">
        {PHONE_PAGES.map((p) => (
          <Link
            key={p.href} href={p.href} aria-current={current(p.href)}
            className="flex flex-col items-center py-1.5 text-center text-xs leading-tight font-semibold aria-[current=page]:bg-brand aria-[current=page]:text-white"
          >
            <p.Icon aria-hidden className="mb-0.5 size-5" />
            {p.label}
            <Ur className="font-normal">{p.ur}</Ur>
          </Link>
        ))}
      </nav>
    </div>
  );
}
