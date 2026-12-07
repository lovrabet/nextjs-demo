import type { Metadata } from "next";
import "./globals.css";

// Root layout for the whole site: defines the browser tab metadata and the <html> language attribute (site copy is in English).
export const metadata: Metadata = {
  title: "Yuntoo Retail · Operations System",
  description: "Enterprise retail B2B system built on Lovrabet identity and operating data.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
