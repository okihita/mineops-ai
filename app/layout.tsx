import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import InlineScript from "./inline-script";
import AppSidebar from "@/components/app-sidebar";
import { OpsProvider } from "@/components/ops-provider";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";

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
  title: {
    default: "MineOps AI — Coal Hauling, Fleet & Fuel Operations MIS",
    template: "%s · MineOps AI",
  },
  description:
    "Shift-level coal hauling, fleet, fuel and maintenance operations dashboard for mining and coal logistics teams.",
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
        <OpsProvider>
          <TooltipProvider>
            <SidebarProvider>
              <AppSidebar />
              <SidebarInset className="min-h-svh">{children}</SidebarInset>
            </SidebarProvider>
            <Toaster position="top-right" closeButton />
          </TooltipProvider>
        </OpsProvider>
      </body>
    </html>
  );
}
