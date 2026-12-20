import type { Metadata } from "next";
import { Receipts } from "@/components/receipts";

export const metadata: Metadata = { title: "Account Receivable" };

export default function Page() {
  return <Receipts />;
}
