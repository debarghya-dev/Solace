import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Fraunces, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { AppShell } from "@/components/AppShell";
import { getActiveSession } from "@/lib/auth";
import { getActiveEngineInfo } from "@/lib/ai-engine";

const fraunces = Fraunces({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-fraunces",
  display: "swap",
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Solace — Quiet AI Support for Your Daily Mind",
  description:
    "A calm, evidence-informed AI mental health companion featuring daily mood check-ins, CBT thought reframing, guided breathing and grounding, emotional insights, and instant crisis safety support.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#F7F5F0",
};

export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: ReactNode }) {
  const session = await getActiveSession();
  const engine = getActiveEngineInfo();

  return (
    <html lang="en" className={`${fraunces.variable} ${jakarta.variable}`}>
      <body className="min-h-dvh bg-[#F7F5F0] text-[#1C2421] font-sans antialiased selection:bg-[#DCEBE3] selection:text-[#1C2421]">
        <AppShell initialSession={session} initialEngine={engine}>
          {children}
        </AppShell>
      </body>
    </html>
  );
}
