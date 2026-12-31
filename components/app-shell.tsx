"use client";

import type { ReactNode } from "react";
import AppSidebar from "@/components/app-sidebar";
import AssistantPanel from "@/components/assistant/assistant-panel";
import { AssistantProvider, useAssistant } from "@/components/assistant/assistant-provider";
import { OpsProvider } from "@/components/ops-provider";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

function Shell({ children }: { children: ReactNode }) {
  const { open, dockedViewport } = useAssistant();

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset
        className={cn(
          "min-h-svh transition-[padding] duration-200 ease-linear",
          !open && "md:pr-11",
          open && dockedViewport && "xl:pr-[380px]"
        )}
      >
        {children}
      </SidebarInset>
      <AssistantPanel />
    </SidebarProvider>
  );
}

export default function AppShell({ children }: { children: ReactNode }) {
  return (
    <OpsProvider>
      <TooltipProvider>
        <AssistantProvider>
          <Shell>{children}</Shell>
        </AssistantProvider>
        <Toaster position="top-right" closeButton />
      </TooltipProvider>
    </OpsProvider>
  );
}
