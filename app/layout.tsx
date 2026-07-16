import type { Metadata } from "next";

import { AppShell } from "@/components/app-shell";
import {
  RepositoryProvider,
  StorageGuard,
} from "@/lib/storage/repository-context";

import "./globals.css";

export const metadata: Metadata = {
  title: "Designer Diary",
  description: "Proof of progress for product designers.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <span className="sr-only">Designer Diary</span>
        <RepositoryProvider>
          <StorageGuard>
            <AppShell>{children}</AppShell>
          </StorageGuard>
        </RepositoryProvider>
      </body>
    </html>
  );
}
