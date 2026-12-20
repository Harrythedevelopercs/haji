import type { Metadata } from "next";
import { Closing } from "@/components/closing";

export const metadata: Metadata = { title: "Weekly Closing" };

export default function Page() {
  return <Closing />;
}
