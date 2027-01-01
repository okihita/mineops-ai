"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ActivityIcon,
  CoinsIcon,
  FlaskConicalIcon,
  Loader2Icon,
  LockKeyholeIcon,
  PlayIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  ThumbsDownIcon,
  ThumbsUpIcon,
  UserCheckIcon,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/auth-provider";
import PageHeader from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { EvalSuiteResult } from "@/lib/ai-eval";
import { ROLE_LABELS, can } from "@/lib/rbac";
import { cn } from "@/lib/utils";

interface AiEventRow {
  id: number;
  actorName: string | null;
  actorRole: string | null;
  route: string;
  question: string;
  intent: string | null;
  provider: string;
  model: string | null;
  answer: string;
  latencyMs: number;
  tokensIn: number;
  tokensOut: number;
  costUsd: number;
  refusal: boolean;
  helpful: boolean | null;
  feedbackComment: string | null;
  createdAt: string;
}

interface EventsData {
  summary: {
    total: number;
    refusals: number;
    refusalRate: number;
    helpfulYes: number;
    feedbackCount: number;
    helpfulRate: number | null;
    avgLatencyMs: number;
    tokensIn: number;
    tokensOut: number;
    costUsd: number;
    actors: number;
  };
  intents: Array<{
    intent: string;
    count: number;
    refusals: number;
    helpfulYes: number;
    feedbackCount: number;
  }>;
  events: AiEventRow[];
}

interface EvalRunSummary {
  id: number;
  total: number;
  passed: number;
  failed: number;
  passRate: number;
  createdAt: string;
  createdByName: string | null;
}

interface EvalsData {
  live: EvalSuiteResult;
  latest: EvalRunSummary | null;
}

const CONTROLS = [
  {
    icon: ShieldCheckIcon,
    title: "Read-only tool surface",
    detail:
      "The assistant cannot write operational records. Scope guards refuse out-of-domain, prompt-injection, secret and SQL-style asks; action guards refuse imperative write verbs and route the user to the right workspace.",
  },
  {
    icon: LockKeyholeIcon,
    title: "Session auth & input hygiene",
    detail:
      "/api/ask and /api/analyze require a signed HTTP-only session. Client snapshots are untrusted: every field is schema-validated and capped (units 40, work orders 60, checks 40, shipments 20) before answering.",
  },
  {
    icon: ActivityIcon,
    title: "Per-call telemetry",
    detail:
      "Every answer writes an ai_events row: actor, route, question, intent, provider, model, latency, tokens, cost, refusal flag and optional thumbs feedback. Secrets and .env values are never read into prompts.",
  },
  {
    icon: CoinsIcon,
    title: "Model & cost control",
    detail:
      "The local deterministic engine is the default. External Gemini analysis stays off unless AI_LLM_ENABLED=true and GEMINI_API_KEY are both set server-side; token usage and estimated USD cost are logged and fall back to local on failure.",
  },
  {
    icon: FlaskConicalIcon,
    title: "Deterministic evaluation",
    detail:
      "A 34-case eval suite checks intent routing, evidence answers, coal-quality export-spec checks, offline P2H capture, predictive-maintenance priority, hauling recovery, governance references and refusal/action guards. Runs are executed live on read and stored in ai_eval_runs only by a Manager with ai:evaluate permission.",
  },
  {
    icon: UserCheckIcon,
    title: "Human-in-the-loop",
    detail:
      "AI never verifies evidence or closes work. Field supervisors capture photos, planners verify field checks and work orders, and every mutation lands in audit_log with the actor and before/after metadata.",
  },
] as const;

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Jakarta",
  });
}

export default function AiGovernancePage() {
  const { user } = useAuth();
  const canView = can(user?.role, "ai_governance:view");
  const [eventsData, setEventsData] = useState<EventsData | null>(null);
  const [evalsData, setEvalsData] = useState<EvalsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [runningEval, setRunningEval] = useState(false);
  const [feedbackBusy, setFeedbackBusy] = useState<number | null>(null);

  useEffect(() => {
    if (!canView) return;
    let active = true;
    const timer = window.setTimeout(() => {
      Promise.all([
        fetch("/api/ai/events?limit=30", { cache: "no-store" }),
        fetch("/api/ai/evals", { cache: "no-store" }),
      ])
        .then(async ([eventsRes, evalsRes]) => {
          if (eventsRes.status === 401 || evalsRes.status === 401) {
            window.dispatchEvent(new Event("mineops:session-expired"));
            return;
          }
          if (eventsRes.status === 403 || evalsRes.status === 403) {
            if (active) {
              setForbidden(true);
              setLoading(false);
            }
            return;
          }
          const [eventsJson, evalsJson] = await Promise.all([
            eventsRes.json(),
            evalsRes.json(),
          ]);
          if (!eventsRes.ok || !evalsRes.ok) {
            throw new Error(
              eventsJson?.error ?? evalsJson?.error ?? "Could not load AI governance telemetry"
            );
          }
          if (!active) return;
          setEventsData(eventsJson as EventsData);
          setEvalsData(evalsJson as EvalsData);
          setForbidden(false);
          setError(null);
          setLoading(false);
        })
        .catch((err) => {
          if (!active) return;
          setError(
            err instanceof Error
              ? err.message
              : "Could not load AI governance telemetry"
          );
          setLoading(false);
        });
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [canView, reloadKey]);

  const failingCases = useMemo(
    () => evalsData?.live.cases.filter((entry) => !entry.passed) ?? [],
    [evalsData]
  );

  async function handleRunEval() {
    if (runningEval) return;
    setRunningEval(true);
    try {
      const response = await fetch("/api/ai/evals", { method: "POST" });
      const data = (await response.json().catch(() => null)) as {
        run?: EvalRunSummary;
        result?: EvalSuiteResult;
        error?: string;
      } | null;
      if (!response.ok || !data?.result || !data?.run) {
        throw new Error(data?.error ?? "Evaluation failed");
      }
      setEvalsData({ live: data.result, latest: data.run });
      setReloadKey((key) => key + 1);
      toast.success("Evaluation stored", {
        description: `${data.run.passed}/${data.run.total} passed · ${data.run.passRate}% pass rate`,
      });
    } catch (err) {
      toast.error("Evaluation failed", {
        description: err instanceof Error ? err.message : "Please try again.",
      });
    } finally {
      setRunningEval(false);
    }
  }

  async function handleFeedback(eventId: number, helpful: boolean) {
    if (feedbackBusy !== null) return;
    setFeedbackBusy(eventId);
    try {
      const response = await fetch(`/api/ai/events/${eventId}/feedback`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ helpful, comment: "" }),
      });
      const data = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;
      if (!response.ok) {
        throw new Error(data?.error ?? "Feedback not saved");
      }
      setReloadKey((key) => key + 1);
      toast.success(helpful ? "Marked helpful" : "Marked not helpful", {
        description: `AI event #${eventId} · feedback stored with audit row`,
      });
    } catch (err) {
      toast.error("Feedback not saved", {
        description: err instanceof Error ? err.message : "Please try again.",
      });
    } finally {
      setFeedbackBusy(null);
    }
  }

  if (!canView || forbidden) {
    return (
      <>
        <PageHeader
          crumbs={[
            { label: "Operations", href: "/" },
            { label: "AI Governance" },
          ]}
        />
        <div className="flex flex-1 flex-col p-4 md:p-6 lg:p-8">
          <div className="mx-auto w-full max-w-[900px]">
            <Card>
              <CardHeader>
                <div className="flex size-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-800 dark:text-amber-300">
                  <ShieldAlertIcon className="size-5" />
                </div>
                <CardTitle className="mt-2 text-lg">
                  AI governance is Manager-only
                </CardTitle>
                <CardDescription>
                  You are signed in as{" "}
                  <span className="font-medium text-foreground">
                    {user?.name} · {user ? ROLE_LABELS[user.role] : "demo user"}
                  </span>
                  . The telemetry and evaluation suite expose cross-actor AI
                  records and are restricted by{" "}
                  <code className="font-mono text-xs">ai_governance:view</code>{" "}
                  on both the page API and the UI.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-sm text-muted-foreground">
                <p>
                  Switch to <strong className="text-foreground">Rudi Hartono
                  (Operations Manager)</strong> from the account menu in the
                  sidebar footer to inspect AI events, refusal rates, helpful
                  feedback and stored evaluation runs.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button asChild variant="outline" size="sm">
                    <Link href="/">Back to Shift Dashboard</Link>
                  </Button>
                  <Button asChild variant="outline" size="sm">
                    <Link href="/field-checks">Open Field Checks</Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader
        crumbs={[
          { label: "Operations", href: "/" },
          { label: "AI Governance" },
        ]}
      />

      <div className="flex flex-1 flex-col p-4 md:p-6 lg:p-8">
        <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-heading text-2xl font-semibold tracking-tight">
                  AI governance &amp; evaluation
                </h1>
                <Badge
                  variant="outline"
                  className="border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                >
                  Manager-only
                </Badge>
              </div>
              <p className="text-sm text-muted-foreground">
                Guardrails, telemetry, model controls and deterministic
                evaluation for the Tanya Ops assistant and Shift Analyst.
                Signed in as {user?.name} · {user ? ROLE_LABELS[user.role] : ""}.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setError(null);
                setLoading(true);
                setReloadKey((key) => key + 1);
              }}
              disabled={loading}
            >
              <ActivityIcon />
              Refresh telemetry
            </Button>
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-20 text-sm text-muted-foreground">
              <Loader2Icon className="size-4 animate-spin" />
              Loading AI telemetry &amp; evaluation suite…
            </div>
          ) : error ? (
            <Card>
              <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
                <ShieldAlertIcon className="size-6 text-destructive" />
                <p className="text-sm font-medium text-destructive">{error}</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setError(null);
                    setLoading(true);
                    setReloadKey((key) => key + 1);
                  }}
                >
                  Retry
                </Button>
              </CardContent>
            </Card>
          ) : eventsData && evalsData ? (
            <>
              <section
                aria-label="AI telemetry summary"
                className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
              >
                <Card>
                  <CardHeader>
                    <CardDescription className="text-xs font-medium">
                      Logged AI calls
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <p className="text-2xl font-semibold tabular-nums">
                      {eventsData.summary.total}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {eventsData.summary.actors} actors ·{" "}
                      {eventsData.summary.feedbackCount} feedback label
                      {eventsData.summary.feedbackCount === 1 ? "" : "s"}
                    </p>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader>
                    <CardDescription className="text-xs font-medium">
                      Refusal rate
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <p className="text-2xl font-semibold tabular-nums text-amber-800 dark:text-amber-300">
                      {eventsData.summary.refusalRate}%
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {eventsData.summary.refusals} refused by scope or action
                      guards
                    </p>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader>
                    <CardDescription className="text-xs font-medium">
                      Helpful rate
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <p className="text-2xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                      {eventsData.summary.helpfulRate === null
                        ? "—"
                        : `${eventsData.summary.helpfulRate}%`}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {eventsData.summary.helpfulYes}/{eventsData.summary.feedbackCount || 0}{" "}
                      marked helpful · add thumbs on events below
                    </p>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader>
                    <CardDescription className="text-xs font-medium">
                      Avg latency &amp; model cost
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <p className="text-2xl font-semibold tabular-nums">
                      {eventsData.summary.avgLatencyMs} ms
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
          {(
            eventsData.summary.tokensIn + eventsData.summary.tokensOut
          ).toLocaleString()}{" "}
          tokens · ${eventsData.summary.costUsd.toFixed(4)} · local-first, external LLM gated
                    </p>
                  </CardContent>
                </Card>
              </section>

              <section
                aria-label="AI governance controls"
                className="space-y-3"
              >
                <div className="space-y-1">
                  <h2 className="font-heading text-lg font-semibold tracking-tight">
                    Active controls
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    Every claim below maps to code in this repo — see README
                    for file references.
                  </p>
                </div>
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {CONTROLS.map((control) => (
                    <Card key={control.title}>
                      <CardHeader className="gap-3">
                        <span className="flex size-9 items-center justify-center rounded-lg bg-amber-500/15 text-amber-800 dark:text-amber-300">
                          <control.icon className="size-4" />
                        </span>
                        <CardTitle className="text-base">
                          {control.title}
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="text-sm leading-relaxed text-muted-foreground">
                        {control.detail}
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </section>

              <Card>
                <CardHeader className="gap-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                        Evaluation suite
                        <Badge
                          variant="outline"
                          className={cn(
                            evalsData.live.passed === evalsData.live.total
                              ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                              : "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                          )}
                        >
                          {evalsData.live.passed}/{evalsData.live.total} passing ·{" "}
                          {evalsData.live.passRate}%
                        </Badge>
                      </CardTitle>
                      <CardDescription>
                        Deterministic fixtures run live on every read; a
                        Manager can persist a run to{" "}
                        <code className="font-mono text-xs">ai_eval_runs</code>{" "}
                        with the button on the right.
                      </CardDescription>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      disabled={runningEval}
                      onClick={() => void handleRunEval()}
                    >
                      {runningEval ? (
                        <Loader2Icon className="animate-spin" />
                      ) : (
                        <PlayIcon />
                      )}
                      {runningEval
                        ? "Running evaluation…"
                        : "Run evaluation & save"}
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span>
                      Latest stored run:{" "}
                      {evalsData.latest ? (
                        <span className="font-medium text-foreground">
                          #{evalsData.latest.id} · {evalsData.latest.passRate}%
                          {" · "}
                          {formatWhen(evalsData.latest.createdAt)} WITA
                          {evalsData.latest.createdByName
                            ? ` · ${evalsData.latest.createdByName}`
                            : ""}
                        </span>
                      ) : (
                        "none stored yet — run the suite to persist"
                      )}
                    </span>
                    <span>{failingCases.length} failing case(s)</span>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {evalsData.live.cases.map((entry) => (
                      <div
                        key={entry.id}
                        className={cn(
                          "flex flex-wrap items-start justify-between gap-2 rounded-lg border p-2.5 text-xs",
                          entry.passed
                            ? "border-emerald-500/20 bg-emerald-500/5"
                            : "border-red-500/30 bg-red-500/5"
                        )}
                      >
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <p className="font-medium">{entry.question}</p>
                          <p className="text-muted-foreground">
                            {entry.category} · expected{" "}
                            <span className="font-mono">{entry.expectedIntent}</span>{" "}
                            · got{" "}
                            <span className="font-mono">{entry.actualIntent}</span>
                          </p>
                          {!entry.passed && entry.missingTerms.length > 0 ? (
                            <p className="text-destructive">
                              Missing: {entry.missingTerms.join(", ")}
                            </p>
                          ) : null}
                        </div>
                        <Badge
                          variant="outline"
                          className={cn(
                            "shrink-0 text-[10px]",
                            entry.passed
                              ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                              : "border-red-500/25 bg-red-500/10 text-red-700 dark:text-red-300"
                          )}
                        >
                          {entry.passed ? "Pass" : "Fail"}
                        </Badge>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              <section aria-label="Intent breakdown" className="space-y-2">
                <h2 className="font-heading text-lg font-semibold tracking-tight">
                  Intent mix
                </h2>
                <div className="flex flex-wrap gap-2">
                  {eventsData.intents.map((row) => (
                    <Badge
                      key={row.intent}
                      variant="outline"
                      className="gap-1.5 py-1 text-xs"
                    >
                      <span className="font-mono">{row.intent}</span>
                      <span className="text-muted-foreground">
                        {row.count} calls
                        {row.refusals > 0 ? ` · ${row.refusals} refused` : ""}
                      </span>
                    </Badge>
                  ))}
                </div>
              </section>

              <section aria-label="Recent AI events" className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-heading text-lg font-semibold tracking-tight">
                    Recent AI events
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Showing {eventsData.events.length} latest of{" "}
                    {eventsData.summary.total} logged calls · newest first
                  </p>
                </div>
                {eventsData.events.length === 0 ? (
                  <Card>
                    <CardContent className="py-10 text-center text-sm text-muted-foreground">
                      No AI events logged yet. Ask Tanya Ops or run the Shift
                      Analyst, then refresh.
                    </CardContent>
                  </Card>
                ) : (
                  <div className="space-y-3">
                    {eventsData.events.map((event) => (
                      <Card key={event.id} className="gap-0 py-0!">
                        <CardContent className="space-y-3 p-4">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge variant="outline" className="font-mono text-[11px]">
                                #{event.id}
                              </Badge>
                              <Badge variant="outline" className="text-[11px]">
                                {event.intent ?? "unknown"}
                              </Badge>
                              <Badge
                                variant="outline"
                                className={cn(
                                  "text-[11px]",
                                  event.refusal
                                    ? "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                                    : "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                                )}
                              >
                                {event.refusal ? "Guard refusal" : "Answered"}
                              </Badge>
                              {event.helpful === true ? (
                                <Badge
                                  variant="outline"
                                  className="border-emerald-500/25 bg-emerald-500/10 text-[11px] text-emerald-700 dark:text-emerald-300"
                                >
                                  Helpful
                                </Badge>
                              ) : event.helpful === false ? (
                                <Badge
                                  variant="outline"
                                  className="border-red-500/25 bg-red-500/10 text-[11px] text-red-700 dark:text-red-300"
                                >
                                  Not helpful
                                </Badge>
                              ) : null}
                            </div>
                            <p className="text-xs text-muted-foreground">
                              {formatWhen(event.createdAt)} WITA
                            </p>
                          </div>
                          <div className="space-y-1">
                            <p className="text-sm font-medium">{event.question}</p>
                            <p className="text-xs text-muted-foreground">
                              {event.actorName ?? "Unknown actor"}
                              {event.actorRole ? ` · ${event.actorRole}` : ""} ·{" "}
                              {event.provider}/{event.model ?? "—"} ·{" "}
                              {event.latencyMs} ms · tokens{" "}
                              {event.tokensIn}/{event.tokensOut} · $
                              {event.costUsd.toFixed(4)} · route{" "}
                              <code className="font-mono">{event.route}</code>
                            </p>
                          </div>
                          <details className="rounded-lg border bg-muted/30 px-3 py-2 text-xs">
                            <summary className="cursor-pointer font-medium">
                              Show logged answer
                            </summary>
                            <pre className="mt-2 max-h-56 overflow-y-auto font-sans whitespace-pre-wrap text-muted-foreground">
                              {event.answer}
                            </pre>
                          </details>
                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              type="button"
                              size="sm"
                              variant={
                                event.helpful === true ? "default" : "outline"
                              }
                              disabled={feedbackBusy !== null}
                              onClick={() =>
                                void handleFeedback(event.id, true)
                              }
                            >
                              <ThumbsUpIcon />
                              Helpful
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant={
                                event.helpful === false ? "default" : "outline"
                              }
                              disabled={feedbackBusy !== null}
                              onClick={() =>
                                void handleFeedback(event.id, false)
                              }
                            >
                              <ThumbsDownIcon />
                              Not helpful
                            </Button>
                            {event.feedbackComment ? (
                              <span className="text-xs text-muted-foreground">
                                “{event.feedbackComment}”
                              </span>
                            ) : null}
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </section>
            </>
          ) : null}
        </div>
      </div>
    </>
  );
}
