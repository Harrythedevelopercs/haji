# Haji Hisab

Ledger app for Haji Zakir Beef Shop: goods, scrap, payments, weekly closing and bills.

## Setup

1. `cp .env.example .env.local` and fill in the Supabase URL and publishable key.
2. Run the files in `supabase/migrations/` in order, once each, in the Supabase SQL Editor.
3. In Supabase, open Authentication > URL Configuration and set the Site URL to where the app runs (`http://localhost:3000` in development).
4. `npm install`, then `npm run dev`.

## Commands

- `npm test`: ledger maths, checked against the old dashboard's formula and Postgres, and the migration with its access rules in an in-memory Postgres
- `npm run lint`
- `npm run build`: static site in `out/`

## Layout

- `src/lib/hisab.ts`: every balance calculation. Balances are never stored.
- `src/components/app-gate.tsx`: login, shop setup and the current shop (`useShop`)
- `src/lib/general-ledger.ts`: double-entry books for the whole shop, built from the same entries
- `src/lib/ledger.tsx`: loads the whole ledger once and saves rows (`useLedger`)
- `src/components/shell.tsx`: header, menu and the chosen day (`useDay`) around the pages in `src/app/`
- `supabase/migrations/`: schema and row level security

The app is a static export so the same build can go inside Capacitor. There is no Next.js server: the browser talks to Supabase directly, and row level security is what protects the data.
