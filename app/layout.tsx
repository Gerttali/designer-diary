import type { Metadata } from "next";
import { Literata, Source_Sans_3 } from "next/font/google";

import { AppShell } from "@/components/app-shell";
import {
  RepositoryProvider,
  StorageGuard,
} from "@/lib/storage/repository-context";

import "./globals.css";

const sans = Source_Sans_3({
  subsets: ["latin"],
  variable: "--font-source-sans",
  display: "swap",
});

const serif = Literata({
  subsets: ["latin"],
  variable: "--font-literata",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Dev Diary",
  description: "A lightweight daily product development diary.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${sans.variable} ${serif.variable}`}>
      <body>
        <span className="sr-only">Dev Diary</span>
        <RepositoryProvider>
          <StorageGuard>
            <AppShell>{children}</AppShell>
          </StorageGuard>
        </RepositoryProvider>
      </body>
    </html>
  );
}
