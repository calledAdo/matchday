import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { Barlow_Condensed, Hanken_Grotesk } from "next/font/google";
import "../styles/tokens.css";
import "../styles/shell.css";
import "../styles/builder.css";
import "../styles/markets.css";
import "../styles/curators.css";
import "../styles/trade.css";
import { Providers } from "../features/shell/providers";
import { Shell } from "../features/shell/shell";

const archivo = Barlow_Condensed({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--barlow", display: "swap" });
const inter = Hanken_Grotesk({ subsets: ["latin"], variable: "--hanken", display: "swap" });

export const metadata: Metadata = {
  title: "Matchday",
  description: "Trade the outcomes of your Fantasy Premier League gameweek.",
};
export const viewport: Viewport = { themeColor: "#0A0F0D", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${archivo.variable} ${inter.variable}`}>
      <body>
        <Suspense>
          <Providers><Shell>{children}</Shell></Providers>
        </Suspense>
      </body>
    </html>
  );
}
