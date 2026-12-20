import type { Metadata } from "next";
import { GeneralLedger } from "@/components/general-ledger";

export const metadata: Metadata = { title: "General Ledger" };

export default function Page() {
  return <GeneralLedger />;
}
