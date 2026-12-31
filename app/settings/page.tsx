"use client";

import { useState, useSyncExternalStore } from "react";
import { RotateCcwIcon, SaveIcon } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/page-header";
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
import { OPS_STORAGE_KEY } from "@/lib/ops-store";
import {
  getTheme,
  setTheme,
  subscribeTheme,
  type Theme,
} from "@/lib/theme";

export default function SettingsPage() {
  const { state, hydrated, setDieselPrice, resetDemo } = useOps();
  const theme = useSyncExternalStore(
    subscribeTheme,
    getTheme,
    () => "light" as Theme
  );
  const [priceInput, setPriceInput] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const priceValue = priceInput ?? String(state.dieselPrice);
  const totalUnits =
    state.unitsByShift.day.length + state.unitsByShift.night.length;

  function handleSavePrice(e: React.FormEvent) {
    e.preventDefault();
    const price = Number(priceValue);
    if (!priceValue.trim() || !Number.isFinite(price) || price <= 0) {
      toast.error("Invalid diesel price", {
        description: "Enter a price above 0 IDR per litre.",
      });
      return;
    }
    setDieselPrice(price);
    setPriceInput(null);
    toast.success("Diesel price updated", {
      description: `Rp ${Math.round(price).toLocaleString()} / L is used in fuel cost calculations.`,
    });
  }

  function handleReset() {
    resetDemo();
    setPriceInput(null);
    setConfirmOpen(false);
    toast.success("Demo dataset reset", {
      description:
        "Shift data, trips, work orders and fuel issues are back to the seed.",
    });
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
              Operating parameters, appearance and the demo dataset stored in
              this browser.
            </p>
          </div>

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
                      min={1}
                      step={100}
                      value={priceValue}
                      onChange={(e) => setPriceInput(e.target.value)}
                    />
                    <p className="text-xs text-muted-foreground">
                      Seed benchmark is Rp 14,500 / L. Changing it recalculates
                      diesel cost and every cost figure immediately.
                    </p>
                  </div>
                  <div>
                    <Button type="submit" size="sm">
                      <SaveIcon />
                      Save diesel price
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
                  Light is the default for new browsers. Keyboard shortcut for
                  the assistant panel: ⌘J / Ctrl+J.
                </p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Demo dataset</CardTitle>
              <CardDescription>
                This proof-of-work runs on seeded data persisted in browser
                localStorage — no server database or login.{" "}
                {hydrated ? "Loaded from this browser." : "Loading seed…"}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-lg border bg-muted/30 p-3">
                  <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                    Units
                  </p>
                  <p className="mt-1 text-lg font-semibold tabular-nums">
                    {totalUnits}
                  </p>
                </div>
                <div className="rounded-lg border bg-muted/30 p-3">
                  <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                    Trips
                  </p>
                  <p className="mt-1 text-lg font-semibold tabular-nums">
                    {state.trips.length}
                  </p>
                </div>
                <div className="rounded-lg border bg-muted/30 p-3">
                  <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                    Work orders
                  </p>
                  <p className="mt-1 text-lg font-semibold tabular-nums">
                    {state.workOrders.length}
                  </p>
                </div>
                <div className="rounded-lg border bg-muted/30 p-3">
                  <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                    Fuel issues
                  </p>
                  <p className="mt-1 text-lg font-semibold tabular-nums">
                    {state.fuelIssues.length}
                  </p>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                Storage key:{" "}
                <code className="rounded border bg-muted px-1.5 py-0.5 font-mono text-[11px]">
                  {OPS_STORAGE_KEY}
                </code>{" "}
                · schema v{state.version}
              </p>
            </CardContent>
            <CardFooter className="justify-between gap-3">
              <p className="text-xs text-muted-foreground">
                Reset replaces the whole store with the seed dataset.
              </p>
              <Button
                type="button"
                variant="outline"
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
                prototype for Kalimantan Coal Pit A/B/C. All tonnage, fuel and
                maintenance numbers are illustrative demo values.
              </p>
              <Separator />
              <ul className="list-disc space-y-1.5 pl-4 text-xs">
                <li>
                  Operational state lives in browser localStorage and survives
                  reloads on this device only.
                </li>
                <li>
                  The AI Shift Analyst calls the local deterministic engine by
                  default; Gemini can be enabled server-side with{" "}
                  <code className="rounded border bg-muted px-1 font-mono text-[11px]">
                    GEMINI_API_KEY
                  </code>
                  .
                </li>
                <li>
                  The Ops Workflow page includes a field reference and Mermaid
                  diagrams of the pit-to-barge chain.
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
              This replaces shifts, trips, work orders, fuel issues and the
              diesel price with the seed dataset. It cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Cancel
              </Button>
            </DialogClose>
            <Button type="button" variant="destructive" onClick={handleReset}>
              Reset demo data
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
