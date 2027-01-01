"use client";

import { useState, useSyncExternalStore } from "react";
import { RotateCcwIcon, SaveIcon, ShieldAlertIcon } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/page-header";
import PwaInstallCard from "@/components/pwa-install-card";
import { useAuth } from "@/components/auth-provider";
import { useOps } from "@/components/ops-provider";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { ROLE_LABELS, can } from "@/lib/rbac";
import {
  getTheme,
  setTheme,
  subscribeTheme,
  type Theme,
} from "@/lib/theme";

export default function SettingsPage() {
  const { user } = useAuth();
  const { state, hydrated, setDieselPrice, resetDemo } = useOps();
  const theme = useSyncExternalStore(
    subscribeTheme,
    getTheme,
    () => "light" as Theme
  );
  const [priceInput, setPriceInput] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [savingPrice, setSavingPrice] = useState(false);
  const [resetting, setResetting] = useState(false);

  const priceValue = priceInput ?? String(state.dieselPrice);
  const totalUnits =
    state.unitsByShift.day.length + state.unitsByShift.night.length;
  const canManagePricing = can(user?.role, "settings:update");
  const canReset = can(user?.role, "demo:reset");

  async function handleSavePrice(e: React.FormEvent) {
    e.preventDefault();
    if (!canManagePricing || savingPrice) return;
    const price = Number(priceValue);
    if (!priceValue.trim() || !Number.isFinite(price) || price <= 0) {
      toast.error("Invalid diesel price", {
        description: "Enter a price above 0 IDR per litre.",
      });
      return;
    }
    setSavingPrice(true);
    try {
      await setDieselPrice(price);
      setPriceInput(null);
      toast.success("Diesel price updated", {
        description: `Rp ${Math.round(price).toLocaleString()} / L is now the effective benchmark; historical transactions keep their snapshotted price.`,
      });
    } catch (error) {
      toast.error("Diesel price not updated", {
        description:
          error instanceof Error ? error.message : "Please try again.",
      });
    } finally {
      setSavingPrice(false);
    }
  }

  async function handleReset() {
    if (!canReset || resetting) return;
    setResetting(true);
    try {
      await resetDemo();
      setPriceInput(null);
      setConfirmOpen(false);
      toast.success("Demo dataset reset", {
        description:
          "Postgres seed restored: shifts, trips, field checks, work orders, shipments and fuel issues.",
      });
    } catch (error) {
      toast.error("Demo data not reset", {
        description:
          error instanceof Error ? error.message : "Please try again.",
      });
    } finally {
      setResetting(false);
    }
  }

  return (
    <>
      <PageHeader
        crumbs={[
          { label: "Operations", href: "/" },
          { label: "Settings" },
        ]}
      />

      <div className="flex flex-1 flex-col p-4 md:p-6 lg:p-8">
        <div className="mx-auto flex w-full max-w-[900px] flex-col gap-6">
          <div className="space-y-1.5">
            <h1 className="font-heading text-2xl font-semibold tracking-tight">
              Workspace settings
            </h1>
            <p className="text-sm text-muted-foreground">
              Operating parameters, appearance and the Postgres-backed demo
              dataset. Signed in as{" "}
              <span className="font-medium text-foreground">
                {user?.name} · {user ? ROLE_LABELS[user.role] : ""}
              </span>
              .
            </p>
          </div>

          {!canManagePricing || !canReset ? (
            <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-3 text-sm text-amber-800 dark:text-amber-300">
              <ShieldAlertIcon className="mt-0.5 size-4 shrink-0" />
              <p>
                Manager-only controls are disabled for this persona. Switch to{" "}
                <span className="font-medium">Rudi Hartono (Operations Manager)</span>{" "}
                from the account menu to change the diesel benchmark or reset the
                demo dataset.
              </p>
            </div>
          ) : null}

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Operating parameters
                </CardTitle>
                <CardDescription>
                  Values used across the shift dashboard, fuel and cost pages.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={handleSavePrice}
                  className="grid gap-3"
                  noValidate
                >
                  <div className="grid gap-2">
                    <Label htmlFor="diesel-price">Diesel price (IDR / L)</Label>
                    <Input
                      id="diesel-price"
                      type="number"
                      inputMode="numeric"
                      min={5000}
                      max={100000}
                      step={100}
                      value={priceValue}
                      disabled={!canManagePricing || savingPrice}
                      onChange={(e) => setPriceInput(e.target.value)}
                    />
                    <p className="text-xs text-muted-foreground">
                      Saving inserts a new effective diesel price row. Existing
                      trips and fuel issues keep the price snapshot at the time
                      of the transaction.
                    </p>
                  </div>
                  <div>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={!canManagePricing || savingPrice}
                    >
                      <SaveIcon />
                      {savingPrice ? "Saving…" : "Save diesel price"}
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Appearance</CardTitle>
                <CardDescription>
                  The theme switch in the header stays in sync with this
                  preference and is saved in this browser.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={theme === "light" ? "default" : "outline"}
                    aria-pressed={theme === "light"}
                    onClick={() => setTheme("light")}
                  >
                    Light mode
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={theme === "dark" ? "default" : "outline"}
                    aria-pressed={theme === "dark"}
                    onClick={() => setTheme("dark")}
                  >
                    Dark mode
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Light is the default. Theme, assistant panel state, guide
                  progress and the active shift stay in browser localStorage as
                  UI preferences only.
                </p>
              </CardContent>
            </Card>

            <div className="lg:col-span-2">
              <PwaInstallCard />
            </div>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Data &amp; persistence
              </CardTitle>
              <CardDescription>
                Operational records live in Neon Postgres (AWS Singapore,
                connection pooled, server-only access).{" "}
                {hydrated ? "Workspace loaded from the database." : "Loading…"}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  ["Units", totalUnits],
                  ["Trips", state.trips.length],
                  ["Work orders", state.workOrders.length],
                  ["Fuel issues", state.fuelIssues.length],
                  ["Field checks", state.fieldChecks.length],
                  ["Barge shipments", state.shipments.length],
                  ["Daily KPI rows", state.dailyKpis.length],
                  [
                    "Port stockpile",
                    state.portMetrics
                      ? `${state.portMetrics.stockpileMT.toLocaleString()} MT`
                      : "—",
                  ],
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="rounded-lg border bg-muted/30 p-3"
                  >
                    <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                      {label}
                    </p>
                    <p className="mt-1 text-lg font-semibold tabular-nums">
                      {value}
                    </p>
                  </div>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                Auth: signed HTTP-only session cookie with role claim · RBAC
                enforced on every API route · all mutations written to{" "}
                <code className="rounded border bg-muted px-1.5 py-0.5 font-mono text-[11px]">
                  audit_log
                </code>
                .
              </p>
            </CardContent>
            <CardFooter className="justify-between gap-3">
              <p className="text-xs text-muted-foreground">
                Reset re-seeds the shared demo database; rate-limited to one
                reset per 10 seconds and Manager-only.
              </p>
              <Button
                type="button"
                variant="outline"
                disabled={!canReset || resetting}
                onClick={() => setConfirmOpen(true)}
              >
                <RotateCcwIcon />
                Reset demo data
              </Button>
            </CardFooter>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">About this demo</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-muted-foreground">
              <p>
                MineOps AI is a coal hauling, fleet and fuel operations MIS
                proof-of-work for a fictional Kalimantan Coal Pit A/B/C
                operation. All tonnage, fuel and maintenance values are
                illustrative demo data — no real company or employee data.
              </p>
              <Separator />
              <ul className="list-disc space-y-1.5 pl-4 text-xs">
                <li>
                  Operational state is stored in Neon Postgres and served only
                  through authenticated API routes; browser localStorage holds
                  only UI preferences.
                </li>
                <li>
                  Field-check photos and fuel receipts are compressed in the
                  browser before upload, stored in Vercel Blob when configured
                  (Postgres fallback for local development) with metadata in
                  Postgres.
                </li>
                <li>
                  The AI Shift Analyst and Tanya Ops use a deterministic local
                  engine by default; Gemini can be enabled server-side with{" "}
                  <code className="rounded border bg-muted px-1 font-mono text-[11px]">
                    GEMINI_API_KEY
                  </code>
                  . AI requests are logged for governance and evaluated by the
                  Manager-only eval suite.
                </li>
              </ul>
            </CardContent>
          </Card>
        </div>
      </div>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reset demo dataset?</DialogTitle>
            <DialogDescription>
              This replaces shifts, trips, field checks, work orders, fuel
              issues, shipments, port metrics, AI history and the diesel price
              in the shared demo database with the seed dataset. It cannot be
              undone and affects every demo visitor.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={resetting}>
                Cancel
              </Button>
            </DialogClose>
            <Button
              type="button"
              variant="destructive"
              disabled={resetting}
              onClick={() => void handleReset()}
            >
              {resetting ? "Resetting…" : "Reset demo data"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
