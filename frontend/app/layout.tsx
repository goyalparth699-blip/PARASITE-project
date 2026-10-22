/**
 * PARASITE — Root Layout
 * =======================
 * Sets the dark theme, global font, and persistent sidebar layout.
 * All pages are rendered inside the sidebar + main-content shell.
 */

import { Suspense } from "react";
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Sidebar } from "@/components/layout/Sidebar";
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
        {/* ── Full-height flex layout with sidebar ── */}
        <div className="flex h-screen overflow-hidden">
          {/* Sidebar — fixed on left */}
          <Suspense fallback={<aside className="h-full w-64 border-r border-white/[0.08] bg-[#0d0d0f]" />}>
            <Sidebar />
          </Suspense>

          {/* Main content area — scrollable */}
          <main className="flex-1 overflow-y-auto" id="main-content">
            {children}
          </main>
        </div>
      </body>
    </html>
  );
}
