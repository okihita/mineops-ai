"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import {
  CircleCheckIcon,
  CircleDotIcon,
  RotateCcwIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  GUIDE_STORAGE_KEY,
  guideForRoute,
  readGuideProgress,
  writeGuideProgress,
} from "@/lib/ops-guide";
import { cn } from "@/lib/utils";

export default function GuidePanel() {
  const pathname = usePathname() ?? "/";
  const plan = guideForRoute(pathname);
  const [progress, setProgress] = useState<Record<string, string[]>>({});
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const id = window.setTimeout(() => {
      setProgress(readGuideProgress());
      setLoaded(true);
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  const normalized =
    !pathname || pathname === "/"
      ? "/"
      : pathname.replace(/\/+$/, "") || "/";
  const doneIds = progress[normalized] ?? [];
  const completed = plan.steps.filter((step) => doneIds.includes(step.id)).length;
  const pct = Math.round((completed / plan.steps.length) * 100);

  function toggleStep(stepId: string) {
    setProgress((prev) => {
      const current = prev[normalized] ?? [];
      const nextIds = current.includes(stepId)
        ? current.filter((id) => id !== stepId)
        : [...current, stepId];
      const next = { ...prev, [normalized]: nextIds };
      writeGuideProgress(next);
      return next;
    });
  }

  function resetPlan() {
    setProgress((prev) => {
      const next = { ...prev, [normalized]: [] };
      writeGuideProgress(next);
      return next;
    });
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold">{plan.title}</p>
            <span className="text-xs tabular-nums text-muted-foreground">
              {completed}/{plan.steps.length} steps
            </span>
          </div>
          <Progress value={pct} className="h-1.5" />
          <p className="text-[11px] text-muted-foreground">
            A quick tour of this page. Check steps off as you go — progress
            stays in this browser ({GUIDE_STORAGE_KEY}).
          </p>
        </div>

        <div className="space-y-2">
          {plan.steps.map((step) => {
            const done = doneIds.includes(step.id);
            return (
              <button
                key={step.id}
                type="button"
                onClick={() => toggleStep(step.id)}
                aria-pressed={done}
                className={cn(
                  "flex w-full cursor-pointer items-start gap-2.5 rounded-lg border p-3 text-left transition-colors",
                  done
                    ? "border-emerald-500/30 bg-emerald-500/5"
                    : "bg-background/60 hover:bg-muted/40"
                )}
              >
                {done ? (
                  <CircleCheckIcon className="mt-0.5 size-4 shrink-0 text-emerald-700 dark:text-emerald-300" />
                ) : (
                  <CircleDotIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                )}
                <span className="min-w-0 space-y-1">
                  <span
                    className={cn(
                      "block text-[13px] font-medium",
                      done && "text-muted-foreground line-through"
                    )}
                  >
                    {step.label}
                  </span>
                  <span className="block text-xs leading-relaxed text-muted-foreground">
                    {step.detail}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={resetPlan}
          disabled={!loaded || doneIds.length === 0}
        >
          <RotateCcwIcon />
          Reset this page&apos;s guide
        </Button>
      </div>
    </div>
  );
}
