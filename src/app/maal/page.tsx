import type { Metadata } from "next";
import { Goods } from "@/components/goods";

export const metadata: Metadata = { title: "Daily Items" };

export default function Page() {
  return <Goods kind="maal" />;
}
