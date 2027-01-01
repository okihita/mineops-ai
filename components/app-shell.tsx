"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2Icon } from "lucide-react";
import AppSidebar from "@/components/app-sidebar";
import AssistantPanel from "@/components/assistant/assistant-panel";
import CommandPalette from "@/components/command-palette";
import {
  AssistantProvider,
  useAssistant,
} from "@/components/assistant/assistant-provider";
import { AuthProvider, useAuth } from "@/components/auth-provider";
import { OpsProvider } from "@/components/ops-provider";
import PwaRegister from "@/components/pwa-register";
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

function ProtectedApp({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/login");
    }
  }, [loading, user, router]);

  if (loading || !user) {
    return (
      <div className="flex min-h-svh items-center justify-center gap-2 bg-background text-sm text-muted-foreground">
        <Loader2Icon className="size-4 animate-spin" />
        Checking session…
      </div>
    );
  }

  return (
    <OpsProvider>
      <TooltipProvider>
        <AssistantProvider>
          <Shell>{children}</Shell>
          <CommandPalette />
        </AssistantProvider>
        <Toaster position="top-right" closeButton />
      </TooltipProvider>
    </OpsProvider>
  );
}

export default function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <AuthProvider>
      <PwaRegister />
      {pathname === "/login" ? (
        <>
          {children}
          <Toaster position="top-right" closeButton />
        </>
      ) : (
        <ProtectedApp>{children}</ProtectedApp>
      )}
    </AuthProvider>
  );
}
