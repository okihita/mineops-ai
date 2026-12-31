"use client";

import Link from "next/link";
import {
  ArrowRightIcon,
  ClipboardCheckIcon,
  FuelIcon,
  RouteIcon,
  ShipIcon,
  TruckIcon,
  WrenchIcon,
  type LucideIcon,
} from "lucide-react";
import { useOps } from "@/components/ops-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { FUEL_VARIANCE_THRESHOLD } from "@/lib/fleet-data";
import { cn } from "@/lib/utils";

interface WorkspaceCard {
  title: string;
  cta: string;
  href: string;
  description: string;
  icon: LucideIcon;
  badge: { label: string; className: string };
  stats: Array<{ label: string; value: string }>;
}

export default function WorkspaceCards() {
  const { state, units, kpis } = useOps();

  const activeOrders = state.workOrders.filter(
    (order) => order.status !== "Resolved"
  ).length;
  const resolvedOrders = state.workOrders.filter(
    (order) => order.status === "Resolved"
  ).length;
  const idleUnits = units.filter((unit) => unit.status === "Idle").length;
  const maintenanceDue = units.filter(
    (unit) => unit.status === "Maintenance Due"
  ).length;
  const shiftTrips = state.trips.filter(
    (trip) => trip.shiftId === state.shiftId
  ).length;
  const avgPayload = shiftTrips > 0 ? kpis.totalCoalMT / shiftTrips : 0;
  const flaggedTrucks = units.filter(
    (unit) =>
      unit.type === "Dump Truck" &&
      unit.payloadMT > 0 &&
      unit.baselineLitersPerMT > 0 &&
      unit.fuelLiters / unit.payloadMT >
        unit.baselineLitersPerMT * FUEL_VARIANCE_THRESHOLD
  ).length;
  const openChecks = state.fieldChecks.filter(
    (check) => check.status === "Open"
  ).length;
  const failedCheckItems = state.fieldChecks.reduce(
    (acc, check) => acc + check.failedCount,
    0
  );
  const activeShipments = state.shipments.filter(
    (shipment) => shipment.status !== "Transshipped"
  ).length;
  const loadingShipments = state.shipments.filter(
    (shipment) => shipment.status === "Loading"
  ).length;
  const demurrageExposure = state.shipments
    .filter((shipment) => shipment.status !== "Transshipped")
    .reduce((acc, shipment) => acc + shipment.demurrageUSD, 0);

  const cards: WorkspaceCard[] = [
    {
      title: "Field Checks (P2H)",
      cta: "Open field checks",
      href: "/field-checks",
      description:
        "Pre-start inspections with required photo evidence and auto work orders.",
      icon: ClipboardCheckIcon,
      badge:
        openChecks > 0
          ? {
              label: `${openChecks} open`,
              className:
                "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300",
            }
          : {
              label: "All verified",
              className:
                "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
            },
      stats: [
        { label: "Checked", value: `${state.fieldChecks.length}` },
        { label: "Failed items", value: `${failedCheckItems}` },
      ],
    },
    {
      title: "Fleet & Units",
      cta: "Open fleet",
      href: "/fleet",
      description: "Roster, filters, unit details and engine hours.",
      icon: TruckIcon,
      badge: {
        label: `${kpis.activeCount}/${kpis.totalUnits} active`,
        className:
          "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
      },
      stats: [
        { label: "Idle units", value: `${idleUnits}` },
        { label: "Service due", value: `${maintenanceDue}` },
      ],
    },
    {
      title: "Hauling Trips",
      cta: "Open trips",
      href: "/trips",
      description: "Trip ledger, payload/fuel records and manual logging.",
      icon: RouteIcon,
      badge: {
        label: `${shiftTrips} this shift`,
        className:
          "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300",
      },
      stats: [
        {
          label: "Coal hauled",
          value: `${kpis.totalCoalMT.toLocaleString()} MT`,
        },
        { label: "Avg payload", value: `${avgPayload.toFixed(1)} MT` },
      ],
    },
    {
      title: "Port & Barge Dispatch",
      cta: "Open port & barge",
      href: "/port",
      description:
        "ROM stockpile, barge queue, laycan windows, quality and demurrage.",
      icon: ShipIcon,
      badge: {
        label:
          loadingShipments > 0
            ? `${loadingShipments} loading`
            : activeShipments > 0
              ? `${activeShipments} active`
              : "All dispatched",
        className:
          loadingShipments > 0
            ? "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300"
            : "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
      },
      stats: [
        {
          label: "Stockpile",
          value: state.portMetrics
            ? `${state.portMetrics.stockpileMT.toLocaleString()} MT`
            : "—",
        },
        {
          label: "Demurrage",
          value: `$${demurrageExposure.toLocaleString("en-US")}`,
        },
      ],
    },
    {
      title: "Fuel & Cost",
      cta: "Open fuel & cost",
      href: "/fuel",
      description: "Burn rate vs baseline, route cost and fuel issue ledger.",
      icon: FuelIcon,
      badge: flaggedTrucks
        ? {
            label: `${flaggedTrucks} flagged`,
            className:
              "border-red-500/25 bg-red-500/10 text-red-700 dark:text-red-300",
          }
        : {
            label: "Within limit",
            className:
              "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
          },
      stats: [
        { label: "Truck burn", value: `${kpis.avgFuelPerMT.toFixed(2)} L/MT` },
        {
          label: "Diesel cost",
          value: `Rp ${(kpis.fuelCostIDR / 1_000_000).toFixed(1)}M`,
        },
      ],
    },
    {
      title: "Equipment Maintenance",
      cta: "Open maintenance",
      href: "/maintenance",
      description: "Work orders and preventive service schedule.",
      icon: WrenchIcon,
      badge: {
        label: `${activeOrders} active`,
        className:
          activeOrders > 0
            ? "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300"
            : "border-border bg-muted text-muted-foreground",
      },
      stats: [
        { label: "Active orders", value: `${activeOrders}` },
        { label: "Resolved", value: `${resolvedOrders}` },
      ],
    },
  ];

  return (
    <section aria-label="Operations workspaces" className="space-y-3">
      <div className="space-y-1">
        <h2 className="font-heading text-lg font-semibold tracking-tight">
          Operations workspaces
        </h2>
        <p className="text-sm text-muted-foreground">
          Each area has its own focused page for deeper work.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {cards.map((card) => (
          <Card key={card.href} className="flex flex-col">
            <CardHeader className="gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-800 dark:text-amber-300">
                  <card.icon className="size-4" />
                </span>
                <Badge
                  variant="outline"
                  className={cn("shrink-0 font-medium", card.badge.className)}
                >
                  {card.badge.label}
                </Badge>
              </div>
              <div className="space-y-1">
                <CardTitle className="text-base">{card.title}</CardTitle>
                <CardDescription>{card.description}</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="flex-1">
              <dl className="grid grid-cols-2 gap-3">
                {card.stats.map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-lg border bg-muted/30 p-2.5"
                  >
                    <dt className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                      {stat.label}
                    </dt>
                    <dd className="mt-1 text-base font-semibold tabular-nums">
                      {stat.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </CardContent>
            <CardFooter>
              <Button asChild variant="outline" size="sm" className="w-full">
                <Link href={card.href}>
                  {card.cta}
                  <ArrowRightIcon />
                </Link>
              </Button>
            </CardFooter>
          </Card>
        ))}
      </div>
    </section>
  );
}
