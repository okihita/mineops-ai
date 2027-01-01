import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import InlineScript from "./inline-script";
import AppShell from "@/components/app-shell";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const THEME_INIT_SCRIPT = `(function(){try{if(localStorage.getItem("mineops.theme")==="dark"){document.documentElement.classList.add("dark")}}catch(e){}})();`;

export const metadata: Metadata = {
  applicationName: "MineOps AI",
  title: {
    default: "MineOps AI — Coal Hauling, Fleet & Fuel Operations MIS",
    template: "%s · MineOps AI",
  },
  description:
    "Shift-level coal hauling, fleet, fuel and maintenance operations dashboard for mining and coal logistics teams.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/app-icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/app-icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { url: "/app-icons/icon.svg", type: "image/svg+xml" },
    ],
    apple: [{ url: "/app-icons/apple-touch-icon.png", sizes: "180x180" }],
    shortcut: "/app-icons/icon.svg",
  },
  appleWebApp: {
    capable: true,
    title: "MineOps AI",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  themeColor: "#d97706",
  colorScheme: "light dark",
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <InlineScript html={THEME_INIT_SCRIPT} />
      </head>
      <body className="min-h-svh bg-background text-foreground">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
