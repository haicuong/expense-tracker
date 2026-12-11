import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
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
  title: "Auth Sandbox — Expense Tracker",
  description: "Basic authentication form sandbox",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-screen antialiased overflow-y-auto`}
    >
      <body className="min-h-screen flex flex-col">
        <header className="border-b border-border bg-card px-6 py-3">
          <div className="mx-auto flex max-w-5xl items-center justify-between">
            <span className="text-sm font-semibold tracking-tight">
              Expense Tracker
            </span>
            <span className="text-xs text-muted-foreground">Auth Sandbox</span>
          </div>
        </header>
        <main className="flex-1 flex items-center justify-center p-4 bg-muted/40">
          {children}
        </main>
      </body>
    </html>
  );
}
