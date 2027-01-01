import { Fragment, type ReactNode } from "react";
import Link from "next/link";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import ThemeToggle from "@/components/theme-toggle";
import AssistantTrigger from "@/components/assistant/assistant-trigger";
import CommandPaletteTrigger from "@/components/command-palette-trigger";
import ConnectivityStatus from "@/components/connectivity-status";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";

type Crumb = { label: string; href?: string };

export default function PageHeader({
  crumbs,
  children,
}: {
  crumbs: Crumb[];
  children?: ReactNode;
}) {
  return (
    <header className="sticky top-0 z-30 flex min-h-14 shrink-0 flex-wrap items-center gap-2 border-b border-border/70 bg-background/80 px-4 py-2.5 backdrop-blur-md md:px-6">
      <SidebarTrigger className="-ml-1.5" />
      <Separator
        orientation="vertical"
        className="mx-1 hidden data-[orientation=vertical]:h-4 md:block"
      />
      <Breadcrumb className="hidden min-w-0 md:block">
        <BreadcrumbList className="flex-nowrap gap-1.5 text-[13px]">
          {crumbs.map((crumb, index) => {
            const isLast = index === crumbs.length - 1;
            return (
              <Fragment key={`${crumb.label}-${index}`}>
                <BreadcrumbItem>
                  {isLast || !crumb.href ? (
                    <BreadcrumbPage className="truncate">
                      {crumb.label}
                    </BreadcrumbPage>
                  ) : (
                    <BreadcrumbLink asChild className="truncate">
                      <Link href={crumb.href}>{crumb.label}</Link>
                    </BreadcrumbLink>
                  )}
                </BreadcrumbItem>
                {!isLast && <BreadcrumbSeparator />}
              </Fragment>
            );
          })}
        </BreadcrumbList>
      </Breadcrumb>
      <div className="ml-auto flex flex-wrap items-center gap-2">
        <ConnectivityStatus />
        {children}
        <CommandPaletteTrigger />
        <AssistantTrigger />
        <ThemeToggle />
      </div>
    </header>
  );
}
