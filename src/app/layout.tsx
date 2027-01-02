import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import "@/styles/pages.css";
import "@/styles/leaderboard.css";
import "@/styles/router.css";
import "@/styles/integrations.css";
import "@/styles/wallet.css";
import "@/styles/home.css";
import "@/styles/docs.css";
import "@/styles/footer.css";
import "@/styles/token.css";
import WalletProvider from "@/components/wallet/WalletProvider";
import { SITE_URL } from "@/lib/integrations";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  // "./" is the address of the page being shown, always on SITE_URL.
  alternates: { canonical: "./" },
  openGraph: { type: "website", siteName: "Unio", url: "./" },
  title: {
    default: "Unio: one API key, up to 10 models",
    template: "%s — Unio",
  },
  description: "Use different AI models through one unified API key. Pick up to 10 and route between them automatically.",
  icons: { icon: "/unio-logo.svg", apple: "/unio-icon.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0B0D12",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <WalletProvider>{children}</WalletProvider>
      </body>
    </html>
  );
}
