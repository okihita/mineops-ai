"use client";

import { useState } from "react";
import {
  Loader2Icon,
  SendIcon,
  SparklesIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { FleetUnit, ShiftId } from "@/lib/fleet-data";

const INITIAL_ANALYSIS =
  "Run a shift analysis or ask a question to inspect fuel anomalies, idle bottlenecks and maintenance risks.";

const QUICK_PROMPTS = [
  "Which dump trucks burned excess fuel today?",
  "Maintenance risks before night shift?",
  "Top hauling route bottleneck?",
];

export default function AiAnalyst({
  shiftId,
  units,
}: {
  shiftId: ShiftId;
  units: FleetUnit[];
}) {
  const [question, setQuestion] = useState("");
  const [analysis, setAnalysis] = useState(INITIAL_ANALYSIS);
  const [source, setSource] = useState<string>("");
  const [loading, setLoading] = useState(false);

  async function runAnalysis(customQuestion?: string) {
    setLoading(true);
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shiftId,
          units,
          question: customQuestion ?? "",
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        analysis?: string;
        source?: string;
        error?: string;
      } | null;
      if (!res.ok || !data?.analysis) {
        throw new Error(data?.error ?? "Analysis request failed");
      }
      setAnalysis(data.analysis);
      setSource(data.source ?? "local-engine");
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Analysis request failed";
      setAnalysis(`Shift analysis unavailable: ${message}`);
      toast.error("AI analysis failed", { description: message });
    } finally {
      setLoading(false);
    }
  }

  function handleAsk(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = question.trim();
    if (!trimmed || loading) return;
    void runAnalysis(trimmed);
  }

  return (
    <Card className="xl:sticky xl:top-20">
      <CardHeader>
        <CardTitle className="text-base">AI Shift Analyst</CardTitle>
        <CardDescription>
          Fuel, idle and maintenance insights from this shift&apos;s dataset.
        </CardDescription>
        <CardAction>
          <Button
            size="sm"
            onClick={() => void runAnalysis()}
            disabled={loading}
          >
            {loading ? (
              <Loader2Icon className="animate-spin" />
            ) : (
              <SparklesIcon />
            )}
            {loading ? "Analyzing..." : "Analyze"}
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div
          aria-live="polite"
          aria-busy={loading}
          className="min-h-[220px] flex-1 overflow-y-auto rounded-lg border bg-muted/30 p-3 text-[13px] leading-relaxed whitespace-pre-wrap"
        >
          {analysis}
        </div>

        {source ? (
          <p className="text-[11px] text-muted-foreground">
            Answered by{" "}
            <Badge variant="outline" className="px-1.5 py-0 font-mono text-[10px]">
              {source}
            </Badge>
          </p>
        ) : null}

        <div className="flex flex-wrap gap-1.5">
          {QUICK_PROMPTS.map((prompt) => (
            <Button
              key={prompt}
              variant="outline"
              size="sm"
              disabled={loading}
              className="h-auto justify-start py-1.5 text-left text-[11px] leading-snug whitespace-normal"
              onClick={() => {
                setQuestion(prompt);
                void runAnalysis(prompt);
              }}
            >
              {prompt}
            </Button>
          ))}
        </div>

        <form onSubmit={handleAsk} className="flex gap-2">
          <Input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about fuel, idle, or maintenance..."
            aria-label="Ask the shift analyst"
            className="flex-1"
          />
          <Button type="submit" disabled={loading || !question.trim()}>
            <SendIcon />
            Ask
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
