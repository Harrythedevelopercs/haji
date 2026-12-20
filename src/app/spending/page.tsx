import type { Metadata } from "next";
import { Spending } from "@/components/spending";

export const metadata: Metadata = { title: "Daily Spending" };

export default function Page() {
  return <Spending />;
}
