"use client";

import { useMemo, useState } from "react";
import {
  ChevronDownIcon,
  CircleCheckIcon,
  CircleDotIcon,
  PlusIcon,
  SearchIcon,
  TimerIcon,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/page-header";
import ShiftSelect from "@/components/shift-select";
import WorkOrderDialog from "@/components/dashboard/work-order-dialog";
import UrlFilterSync from "@/components/url-filter-sync";
import { useAuth } from "@/components/auth-provider";
import { useOps } from "@/components/ops-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { MaintenanceOrder } from "@/lib/fleet-data";
import { can } from "@/lib/rbac";
import { cn } from "@/lib/utils";

type WorkOrderStatus = MaintenanceOrder["status"];

const WO_STATUS_ORDER: WorkOrderStatus[] = ["Open", "In Progress", "Resolved"];

const WO_STATUS_META: Record<
  WorkOrderStatus,
  { icon: LucideIcon; className: string }
> = {
  Open: {
    icon: CircleDotIcon,
    className: "border-border bg-muted/60 text-muted-foreground",
  },
  "In Progress": {
    icon: TimerIcon,
    className:
      "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  },
  Resolved: {
    icon: CircleCheckIcon,
    className:
      "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
};

const PRIORITY_BADGE: Record<MaintenanceOrder["priority"], string> = {
  Critical: "border-red-500/25 bg-red-500/10 text-red-700 dark:text-red-300",
  High: "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  Routine: "border-border bg-muted text-muted-foreground",
};

export default function MaintenancePage() {
  const { state, shift, units, setWorkOrderStatus, createWorkOrder } = useOps();
  const { user } = useAuth();
  const canCreateOrder = can(user?.role, "work_order:create");
  const canUpdateOrder = can(user?.role, "work_order:update");
  const workOrders = state.workOrders;
  const [query, setQuery] = useState("");

  const filteredOrders = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return workOrders;
    return workOrders.filter((order) =>
      `${order.id} ${order.unitId} ${order.issue} ${order.assignedTo} ${order.priority} ${order.status}`
        .toLowerCase()
        .includes(q)
    );
  }, [workOrders, query]);

  const counts = {
    open: workOrders.filter((order) => order.status === "Open").length,
    inProgress: workOrders.filter((order) => order.status === "In Progress")
      .length,
    resolved: workOrders.filter((order) => order.status === "Resolved").length,
  };

  const schedule = useMemo(
    () =>
      units
        .map((unit) => {
          const remaining = unit.serviceIntervalHours - unit.engineHours;
          const condition =
            remaining <= 0
              ? "Overdue"
              : remaining <= 25
                ? "Due soon"
                : remaining <= 50
                  ? "Watch"
                  : "OK";
          return { ...unit, remaining, condition };
        })
        .sort((a, b) => a.remaining - b.remaining),
    [units]
  );

  const dueCount = schedule.filter(
    (unit) => unit.condition === "Due soon" || unit.condition === "Overdue"
  ).length;

  async function handleStatus(id: string, status: WorkOrderStatus) {
    try {
      await setWorkOrderStatus(id, status);
      toast.success("Work order updated", {
        description: `${id} marked ${status}`,
      });
    } catch (error) {
      toast.error("Work order not updated", {
        description:
          error instanceof Error ? error.message : "Please try again.",
      });
    }
  }

  return (
    <>
      <PageHeader
        crumbs={[
          { label: "Operations", href: "/" },
          { label: "Equipment Maintenance" },
        ]}
      >
        <ShiftSelect />
      </PageHeader>
      <UrlFilterSync param="q" onApply={setQuery} />

      <div className="flex flex-1 flex-col p-4 md:p-6 lg:p-8">
        <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5">
              <h1 className="font-heading text-2xl font-semibold tracking-tight">
                Equipment maintenance
              </h1>
              <p className="text-sm text-muted-foreground">
                Work orders and preventive service schedule ·{" "}
                {shift.label}
              </p>
            </div>
            {canCreateOrder ? (
              <WorkOrderDialog
                units={units}
                onCreate={createWorkOrder}
                trigger={
                  <Button>
                    <PlusIcon />
                    New work order
                  </Button>
                }
              />
            ) : (
              <Badge
                variant="outline"
                className="h-9 px-3 text-xs text-muted-foreground"
              >
                Planner or Manager creates work orders
              </Badge>
            )}
          </div>

          <section
            aria-label="Maintenance summary"
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <Card>
              <CardHeader>
                <CardDescription className="text-xs font-medium">
                  Open
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold tabular-nums">
                  {counts.open}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Waiting for a mechanic
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardDescription className="text-xs font-medium">
                  In progress
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold tabular-nums text-amber-800 dark:text-amber-300">
                  {counts.inProgress}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Workshop has started work
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardDescription className="text-xs font-medium">
                  Resolved
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                  {counts.resolved}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Closed on this demo dataset
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardDescription className="text-xs font-medium">
                  Service due soon
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p
                  className={cn(
                    "text-2xl font-semibold tabular-nums",
                    dueCount > 0 && "text-red-600 dark:text-red-400"
                  )}
                >
                  {dueCount}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Units within 25 engine hours
                </p>
              </CardContent>
            </Card>
          </section>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Active work orders</CardTitle>
              <CardDescription>
                Change status from the dropdown. Created work orders appear in
                Fleet &amp; Units, the Action Center, the handover watchlist and
                the audit log.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                <div className="relative w-full sm:max-w-sm">
                  <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search ID, unit, issue, status or assignee…"
                    aria-label="Filter work orders"
                    className="h-8 pl-8 text-xs"
                  />
                </div>
                <p className="text-[11px] text-muted-foreground">
                  {query.trim()
                    ? `${filteredOrders.length} of ${workOrders.length} shown`
                    : `${workOrders.length} work orders`}
                </p>
              </div>
              {workOrders.length === 0 ? (
                <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                  No work orders yet. Create one above.
                </p>
              ) : filteredOrders.length === 0 ? (
                <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                  <p>No work orders match “{query.trim()}”.</p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="mt-3"
                    onClick={() => setQuery("")}
                  >
                    Clear filter
                  </Button>
                </div>
              ) : (
                filteredOrders.map((order) => {
                  const meta = WO_STATUS_META[order.status];
                  const StatusIcon = meta.icon;
                  return (
                    <div
                      key={order.id}
                      className="flex flex-col gap-3 rounded-lg border bg-background/60 p-4 sm:flex-row sm:items-start sm:justify-between"
                    >
                      <div className="min-w-0 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold">
                            {order.id}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            Unit{" "}
                            <span className="font-mono text-foreground">
                              {order.unitId}
                            </span>
                          </span>
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[10px] tracking-wide uppercase",
                              PRIORITY_BADGE[order.priority]
                            )}
                          >
                            {order.priority}
                          </Badge>
                        </div>
                        <p className="text-sm">{order.issue}</p>
                        <p className="text-xs text-muted-foreground">
                          Assigned to {order.assignedTo}
                        </p>
                      </div>
                      {canUpdateOrder ? (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="outline"
                              size="sm"
                              className={cn(
                                "min-w-[132px] justify-between gap-1.5",
                                meta.className
                              )}
                            >
                              <StatusIcon className="size-3.5" />
                              {order.status}
                              <ChevronDownIcon className="size-3.5 opacity-60" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-44">
                            {WO_STATUS_ORDER.map((status) => {
                              const ItemIcon = WO_STATUS_META[status].icon;
                              return (
                                <DropdownMenuItem
                                  key={status}
                                  onSelect={() =>
                                    void handleStatus(order.id, status)
                                  }
                                >
                                  <ItemIcon />
                                  {status}
                                </DropdownMenuItem>
                              );
                            })}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      ) : (
                        <Badge
                          variant="outline"
                          className={cn(
                            "min-w-[132px] justify-center gap-1.5 px-2.5 py-1.5",
                            meta.className
                          )}
                        >
                          <StatusIcon className="size-3.5" />
                          {order.status}
                        </Badge>
                      )}
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>

          <Card className="gap-0 overflow-hidden py-0!">
            <CardHeader className="border-b py-4">
              <CardTitle className="text-base">
                Preventive maintenance schedule
              </CardTitle>
              <CardDescription>
                Engine hours versus service interval for the units on the
                active shift, sorted by remaining hours.
              </CardDescription>
            </CardHeader>
            <Table>
              <TableHeader className="bg-muted/40">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="px-3">Unit</TableHead>
                  <TableHead className="px-3">Model</TableHead>
                  <TableHead className="px-3">Route</TableHead>
                  <TableHead className="px-3 text-right">Engine hrs</TableHead>
                  <TableHead className="px-3 text-right">Interval</TableHead>
                  <TableHead className="px-3 text-right">Remaining</TableHead>
                  <TableHead className="px-3">Condition</TableHead>
                  <TableHead className="px-3 text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {schedule.map((unit) => (
                  <TableRow key={unit.id}>
                    <TableCell className="px-3 py-2.5 font-medium">
                      {unit.id}
                    </TableCell>
                    <TableCell className="px-3 py-2.5 text-muted-foreground">
                      {unit.model}
                    </TableCell>
                    <TableCell className="px-3 py-2.5 text-muted-foreground">
                      {unit.route}
                    </TableCell>
                    <TableCell className="px-3 py-2.5 text-right tabular-nums">
                      {unit.engineHours.toLocaleString()}
                    </TableCell>
                    <TableCell className="px-3 py-2.5 text-right tabular-nums text-muted-foreground">
                      {unit.serviceIntervalHours.toLocaleString()}
                    </TableCell>
                    <TableCell
                      className={cn(
                        "px-3 py-2.5 text-right tabular-nums",
                        unit.condition === "Overdue" &&
                          "font-semibold text-red-600 dark:text-red-400",
                        unit.condition === "Due soon" &&
                          "font-semibold text-amber-800 dark:text-amber-300"
                      )}
                    >
                      {unit.remaining} h
                    </TableCell>
                    <TableCell className="px-3 py-2.5">
                      <Badge
                        variant="outline"
                        className={cn(
                          unit.condition === "Overdue" &&
                            "border-red-500/25 bg-red-500/10 text-red-700 dark:text-red-300",
                          unit.condition === "Due soon" &&
                            "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300",
                          unit.condition === "Watch" &&
                            "border-sky-500/25 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                        )}
                      >
                        {unit.condition}
                      </Badge>
                    </TableCell>
                    <TableCell className="px-3 py-2.5 text-right">
                      {unit.remaining <= 50 && canCreateOrder ? (
                        <WorkOrderDialog
                          units={units}
                          defaultUnitId={unit.id}
                          defaultIssue={`Preventive service due — ${unit.engineHours}/${unit.serviceIntervalHours} engine hours on ${unit.id}.`}
                          onCreate={createWorkOrder}
                          trigger={
                            <Button size="sm" variant="outline">
                              Schedule
                            </Button>
                          }
                        />
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </div>
      </div>
    </>
  );
}
