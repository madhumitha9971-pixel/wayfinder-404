import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
});

export const metadata: Metadata = {
  title: "WAYFINDER — Signal Forensics Lab",
  description:
    "Web resource intelligence platform for investigating missing routes, reconstructing Route DNA, and recovering lost destinations.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable} dark`}>
      <body className="bg-[#0B0D10] font-sans text-zinc-200 antialiased selection:bg-blue-500/30 selection:text-blue-100">
        {children}
      </body>
    </html>
  );
}
