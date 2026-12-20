import type { Metadata } from "next";
import { Suspense } from "react";
import { ClientLedger } from "@/components/client-ledger";

export const metadata: Metadata = { title: "Client Ledger" };

export default function Page() {
  return <Suspense><ClientLedger /></Suspense>;
}
