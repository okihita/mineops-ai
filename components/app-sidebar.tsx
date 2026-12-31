"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  FuelIcon,
  LayoutDashboard,
  MessageSquareTextIcon,
  Pickaxe,
  RouteIcon,
  SettingsIcon,
  TruckIcon,
  WorkflowIcon,
  WrenchIcon,
  type LucideIcon,
} from "lucide-react";
import pkg from "@/package.json";
import { useAssistant } from "@/components/assistant/assistant-provider";
import { useOps } from "@/components/ops-provider";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";

type NavItem = {
  title: string;
  href: string;
  icon: LucideIcon;
  badge?: "openWorkOrders";
};

const MAIN_NAV: NavItem[] = [
  { title: "Shift Dashboard", href: "/", icon: LayoutDashboard },
  { title: "Fleet & Units", href: "/fleet", icon: TruckIcon },
  { title: "Hauling Trips", href: "/trips", icon: RouteIcon },
  { title: "Fuel & Cost", href: "/fuel", icon: FuelIcon },
  {
    title: "Equipment Maintenance",
    href: "/maintenance",
    icon: WrenchIcon,
    badge: "openWorkOrders",
  },
];

const BOTTOM_NAV: NavItem[] = [
  { title: "Ops Workflow", href: "/ops-workflow", icon: WorkflowIcon },
  { title: "Settings", href: "/settings", icon: SettingsIcon },
];

export default function AppSidebar() {
  const pathname = usePathname();
  const { isMobile, setOpenMobile } = useSidebar();
  const { state } = useOps();
  const { open: assistantOpen, openPanel } = useAssistant();
  const openWorkOrders = state.workOrders.filter(
    (order) => order.status !== "Resolved"
  ).length;

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);
  const closeMobileNav = () => {
    if (isMobile) setOpenMobile(false);
  };
  const handleOpenAssistant = () => {
    if (isMobile) setOpenMobile(false);
    openPanel();
  };

  const renderItems = (items: NavItem[]) =>
    items.map((item) => {
      const active = isActive(item.href);
      const badgeCount = item.badge === "openWorkOrders" ? openWorkOrders : 0;
      return (
        <SidebarMenuItem key={item.title}>
          <SidebarMenuButton
            asChild
            isActive={active}
            tooltip={item.title}
            className="data-[active=true]:bg-amber-500/15 data-[active=true]:font-medium data-[active=true]:text-foreground dark:data-[active=true]:bg-amber-400/15"
          >
            <Link href={item.href} onClick={closeMobileNav}>
              <item.icon />
              <span>{item.title}</span>
            </Link>
          </SidebarMenuButton>
          {badgeCount > 0 ? (
            <SidebarMenuBadge aria-label={`${badgeCount} active work orders`}>
              {badgeCount}
            </SidebarMenuBadge>
          ) : null}
        </SidebarMenuItem>
      );
    });

  return (
    <Sidebar collapsible="icon" variant="inset">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild tooltip="MineOps AI">
              <Link href="/">
                <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-amber-500 text-zinc-950 shadow-sm">
                  <Pickaxe className="size-4" />
                </div>
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-semibold">MineOps AI</span>
                  <span className="truncate text-xs text-muted-foreground">
                    Mining Operations MIS
                  </span>
                </div>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Operations</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {renderItems(MAIN_NAV)}
              <SidebarMenuItem>
                <SidebarMenuButton
                  type="button"
                  isActive={assistantOpen}
                  onClick={handleOpenAssistant}
                  tooltip="Tanya Ops (⌘J)"
                  className="data-[active=true]:bg-amber-500/15 data-[active=true]:font-medium data-[active=true]:text-foreground dark:data-[active=true]:bg-amber-400/15"
                >
                  <MessageSquareTextIcon />
                  <span>Tanya Ops</span>
                </SidebarMenuButton>
                <SidebarMenuBadge className="font-mono text-[10px]">
                  ⌘J
                </SidebarMenuBadge>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup className="mt-auto">
          <SidebarGroupLabel>Reference</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>{renderItems(BOTTOM_NAV)}</SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <div className="flex items-center gap-2 rounded-lg border border-sidebar-border bg-background/60 px-2.5 py-2 text-xs">
          <span className="relative flex size-2 shrink-0">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60" />
            <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
          </span>
          <div className="flex-1 overflow-hidden group-data-[collapsible=icon]:hidden">
            <div className="truncate font-medium text-sidebar-foreground">
              Local engine ready
            </div>
            <div className="truncate text-[11px] text-muted-foreground">
              Demo dataset · Pit A/B/C
            </div>
          </div>
          <span className="shrink-0 text-[11px] text-muted-foreground group-data-[collapsible=icon]:hidden">
            v{pkg.version}
          </span>
        </div>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
