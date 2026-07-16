import type { Metadata } from "next";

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
        {children}
      </body>
    </html>
  );
}
