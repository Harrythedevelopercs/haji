import type { Metadata } from "next";
import { Parties } from "@/components/parties";

export const metadata: Metadata = { title: "Clients" };

export default function Page() {
  return <Parties />;
}
