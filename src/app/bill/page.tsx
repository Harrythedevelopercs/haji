import type { Metadata } from "next";
import { Suspense } from "react";
import { Bill } from "@/components/bill";

export const metadata: Metadata = { title: "Bill" };

export default function Page() {
  return <Suspense><Bill /></Suspense>;
}
