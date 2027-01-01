"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronDownIcon,
  ClipboardCheckIcon,
  FileBarChartIcon,
  FuelIcon,
  GaugeIcon,
  LayersIcon,
  LayoutDashboard,
  ListChecksIcon,
  LogOutIcon,
  MessageSquareTextIcon,
  Pickaxe,
  RouteIcon,
  ScrollTextIcon,
  SettingsIcon,
  ShipIcon,
  ShieldCheckIcon,
  SparklesIcon,
  TruckIcon,
  WorkflowIcon,
  WeightIcon,
  WrenchIcon,
  type LucideIcon,
} from "lucide-react";
import pkg from "@/package.json";
import { useAssistant } from "@/components/assistant/assistant-provider";
import { useAuth } from "@/components/auth-provider";
import { useOps } from "@/components/ops-provider";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { ROLE_LABELS, can, type Permission } from "@/lib/rbac";

type NavItem = {
  title: string;
  href: string;
  icon: LucideIcon;
  badge?: "openWorkOrders";
  permission?: Permission;
};

const MAIN_NAV: NavItem[] = [
  { title: "Shift Dashboard", href: "/", icon: LayoutDashboard },
  { title: "Field Checks", href: "/field-checks", icon: ClipboardCheckIcon },
  { title: "Fleet & Units", href: "/fleet", icon: TruckIcon },
  { title: "Hauling Trips", href: "/trips", icon: RouteIcon },
  { title: "Dispatch Board", href: "/dispatch", icon: GaugeIcon },
  { title: "Port & Barge", href: "/port", icon: ShipIcon },
  { title: "Stockpile & Quality", href: "/stockpile", icon: LayersIcon },
  { title: "Weighbridge Tickets", href: "/weighbridge", icon: WeightIcon },
  { title: "Fuel & Cost", href: "/fuel", icon: FuelIcon },
  {
    title: "Equipment Maintenance",
    href: "/maintenance",
    icon: WrenchIcon,
    badge: "openWorkOrders",
  },
  {
    title: "Action Center",
    href: "/actions",
    icon: ListChecksIcon,
  },
  {
    title: "Ops Intelligence",
    href: "/intelligence",
    icon: SparklesIcon,
  },
];

const BOTTOM_NAV: NavItem[] = [
  { title: "Reports & Handover", href: "/reports", icon: FileBarChartIcon },
  { title: "Audit Trail", href: "/audit", icon: ScrollTextIcon },
  { title: "Ops Workflow", href: "/ops-workflow", icon: WorkflowIcon },
  {
    title: "AI Governance",
    href: "/ai-governance",
    icon: ShieldCheckIcon,
    permission: "ai_governance:view",
  },
  { title: "Settings", href: "/settings", icon: SettingsIcon },
];

function initials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export default function AppSidebar() {
  const pathname = usePathname();
  const { isMobile, setOpenMobile } = useSidebar();
  const { state } = useOps();
  const { user, logout } = useAuth();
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
    items
      .filter((item) => !item.permission || can(user?.role, item.permission))
      .map((item) => {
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
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton
                  size="lg"
                  tooltip={`${user?.name ?? "Account"} · ${user ? ROLE_LABELS[user.role] : ""}`}
                  className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
                >
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-xs font-semibold text-amber-800 dark:text-amber-300">
                    {user ? initials(user.name) : "—"}
                  </span>
                  <span className="grid flex-1 text-left text-sm leading-tight">
                    <span className="truncate font-medium">
                      {user?.name ?? "Demo account"}
                    </span>
                    <span className="truncate text-xs text-muted-foreground">
                      {user ? ROLE_LABELS[user.role] : ""}
                    </span>
                  </span>
                  <ChevronDownIcon className="ml-auto size-4 opacity-60" />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                side={isMobile ? "bottom" : "top"}
                align="start"
                className="w-64"
              >
                <DropdownMenuLabel className="space-y-0.5">
                  <span className="block text-sm font-medium">{user?.name}</span>
                  <span className="block text-xs font-normal text-muted-foreground">
                    {user?.email}
                  </span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <div className="space-y-0.5 px-2 py-1.5 text-xs text-muted-foreground">
                  <p className="font-medium text-foreground">
                    {user ? ROLE_LABELS[user.role] : ""}
                  </p>
                  <p>{user?.title}</p>
                  <p className="pt-1 text-[11px]">
                    Demo SSO · RBAC enforced server-side
                  </p>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={() => {
                    if (isMobile) setOpenMobile(false);
                    void logout();
                  }}
                >
                  <LogOutIcon />
                  Switch persona / sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
        <div className="flex items-center gap-2 rounded-lg border border-sidebar-border bg-background/60 px-2.5 py-2 text-xs">
          <span className="relative flex size-2 shrink-0">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60" />
            <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
          </span>
          <div className="flex-1 overflow-hidden group-data-[collapsible=icon]:hidden">
            <div className="truncate font-medium text-sidebar-foreground">
              Postgres · Neon ready
            </div>
            <div className="truncate text-[11px] text-muted-foreground">
              Signed in · audit log on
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
