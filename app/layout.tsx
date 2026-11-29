import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL("https://ultimaxfx.com"),
  title: "UltimaxFX — Trade global markets, one tap at a time",
  description:
    "Professional trading signals across Forex, Stocks, Indices, Commodities & Crypto with one-tap execution.",
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/brand-logo.png?v=2", type: "image/png" },
      { url: "/favicon.ico?v=2" },
    ],
    shortcut: ["/brand-logo.png?v=2"],
    apple: [{ url: "/brand-logo.png?v=2" }],
  },
  openGraph: {
    title: "UltimaxFX — Trade global markets, one tap at a time",
    description:
      "Professional trading signals across Forex, Stocks, Indices, Commodities & Crypto with one-tap execution.",
    images: [{ url: "/brand-logo.png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#07090F",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className={`${inter.className} bg-[#07090F] text-slate-100 antialiased`}>
        {children}
      </body>
    </html>
  );
}
