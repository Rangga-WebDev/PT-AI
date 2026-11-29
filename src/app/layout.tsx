/** @format */

import type { Metadata } from "next";
import "./globals.css";

import { fontBody, fontHeading, fontMono } from "@/lib/fonts";

export const metadata: Metadata = {
  title: {
    default: "PINTARA — Gustaf's Learning Platform",
    template: "%s — PINTARA",
  },
  description:
    "PINTARA (Intelligent Programmed Learning System): sistem pembelajaran terprogram dengan integrasi AI untuk meningkatkan kemampuan berpikir kritis mahasiswa dalam Pendidikan Kewarganegaraan.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      className={`${fontHeading.variable} ${fontBody.variable} ${fontMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
