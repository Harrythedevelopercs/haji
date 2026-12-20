import type { Metadata, Viewport } from "next";
import { AppGate } from "@/components/app-gate";
import { Shell } from "@/components/shell";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Haji Hisab", template: "%s · Haji Hisab" },
  description: "Maal, kachra, wasooli aur bill ka hisab",
};

export const viewport: Viewport = { themeColor: "#B71C1C", viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ur-Latn">
      <body className="min-h-dvh">
        <AppGate><Shell>{children}</Shell></AppGate>
      </body>
    </html>
  );
}
