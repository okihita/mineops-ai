"use client";

import { useEffect, useId, useState, useSyncExternalStore } from "react";
import { TriangleAlertIcon } from "lucide-react";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { getTheme, subscribeTheme, type Theme } from "@/lib/theme";
import { cn } from "@/lib/utils";

const LIGHT_VARS = {
  primaryColor: "#fef3c7",
  primaryTextColor: "#18181b",
  primaryBorderColor: "#d97706",
  lineColor: "#8b8b95",
  secondaryColor: "#f4f4f5",
  tertiaryColor: "#fafafa",
  clusterBkg: "#f4f4f5",
  clusterBorder: "#d4d4d8",
  edgeLabelBackground: "#ffffff",
};

const DARK_VARS = {
  primaryColor: "#451a03",
  primaryTextColor: "#fafafa",
  primaryBorderColor: "#f59e0b",
  lineColor: "#71717a",
  secondaryColor: "#27272a",
  tertiaryColor: "#18181b",
  clusterBkg: "#27272a",
  clusterBorder: "#3f3f46",
  edgeLabelBackground: "#18181b",
};

export default function MermaidDiagram({
  chart,
  label,
  className,
}: {
  chart: string;
  label: string;
  className?: string;
}) {
  const reactId = useId();
  const id = reactId.replace(/[^a-zA-Z0-9_-]/g, "");
  const theme = useSyncExternalStore(
    subscribeTheme,
    getTheme,
    () => "light" as Theme
  );
  const [svg, setSvg] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function renderChart() {
      try {
        const mermaid = (await import("mermaid")).default;
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          theme: "base",
          fontFamily:
            "var(--font-geist-sans), ui-sans-serif, system-ui, sans-serif",
          themeVariables: {
            ...(theme === "dark" ? DARK_VARS : LIGHT_VARS),
            fontFamily:
              "var(--font-geist-sans), ui-sans-serif, system-ui, sans-serif",
            fontSize: "14px",
          },
          flowchart: {
            curve: "basis",
            padding: 14,
            nodeSpacing: 36,
            rankSpacing: 48,
            useMaxWidth: true,
          },
        });
        const result = await mermaid.render(
          `mermaid-${id}-${theme}-${Date.now()}`,
          chart
        );
        if (!cancelled) {
          setSvg(result.svg);
          setError(null);
        }
      } catch (renderError) {
        if (!cancelled) {
          setSvg("");
          setError(
            renderError instanceof Error
              ? renderError.message
              : "Diagram could not be rendered."
          );
        }
      }
    }

    void renderChart();
    return () => {
      cancelled = true;
    };
  }, [chart, id, theme]);

  if (error) {
    return (
      <Alert variant="destructive">
        <TriangleAlertIcon />
        <AlertTitle>Diagram failed to render</AlertTitle>
        <AlertDescription>{error}</AlertDescription>
      </Alert>
    );
  }

  if (!svg) {
    return (
      <div className="space-y-2" aria-busy="true" aria-live="polite">
        <span className="sr-only">Rendering diagram…</span>
        <Skeleton className="h-[300px] w-full rounded-lg" />
      </div>
    );
  }

  return (
    <div className="w-full overflow-x-auto rounded-lg border bg-muted/20 p-4">
      <div
        role="img"
        aria-label={label}
        className={cn(
          "mermaid-diagram mx-auto min-w-[720px] [&_svg]:mx-auto [&_svg]:h-auto [&_svg]:max-w-full",
          className
        )}
        dangerouslySetInnerHTML={{ __html: svg }}
      />
    </div>
  );
}
