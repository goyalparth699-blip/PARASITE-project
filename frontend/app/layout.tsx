/**
 * PARASITE — Root Layout
 * =======================
 * Sets the dark theme, global font, and persistent sidebar layout.
 * All pages are rendered inside the sidebar + main-content shell.
 */

import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { AppShell } from "@/components/layout/AppShell";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    template: "%s | PARASITE",
    default: "PARASITE — Document Automation",
  },
  description:
    "Process Automation & Recognition System for Intelligent Task Execution",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body
        className={`${geistSans.variable} ${geistMono.variable} bg-[#0a0a0c] text-white antialiased`}
      >
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
