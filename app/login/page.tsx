"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRightIcon,
  ClipboardCheckIcon,
  HardHatIcon,
  Loader2Icon,
  Pickaxe,
  ShieldCheckIcon,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ROLE_LABELS, type UserRole } from "@/lib/rbac";

interface Persona {
  id: string;
  email: string;
  name: string;
  title: string;
  role: UserRole;
  roleDescription: string;
}

const ROLE_ICONS: Record<UserRole, typeof HardHatIcon> = {
  field_supervisor: HardHatIcon,
  ops_planner: ClipboardCheckIcon,
  manager: ShieldCheckIcon,
};

export default function LoginPage() {
  const router = useRouter();
  const { user, refresh } = useAuth();
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      fetch("/api/auth/personas", { cache: "no-store" })
        .then((response) => response.json())
        .then((data: { personas?: Persona[] }) => {
          if (!active) return;
          setPersonas(data.personas ?? []);
          setLoading(false);
        })
        .catch(() => {
          if (!active) return;
          setLoading(false);
          toast.error("Could not load demo personas");
        });
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, []);

  async function signIn(persona: Persona) {
    if (busyId) return;
    setBusyId(persona.id);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: persona.id }),
      });
      const data = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;
      if (!response.ok) {
        throw new Error(data?.error ?? "Could not sign in");
      }
      await refresh();
      const nextPath = new URLSearchParams(window.location.search).get("next");
      router.replace(nextPath && nextPath.startsWith("/") ? nextPath : "/");
      router.refresh();
      toast.success(`Signed in as ${persona.name}`, {
        description: ROLE_LABELS[persona.role],
      });
    } catch (error) {
      toast.error("Sign-in failed", {
        description:
          error instanceof Error ? error.message : "Please try again.",
      });
      setBusyId(null);
    }
  }

  return (
    <main className="flex min-h-svh flex-col bg-muted/30">
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center gap-8 px-4 py-10 md:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5">
              <span className="flex size-10 items-center justify-center rounded-xl bg-amber-500 text-zinc-950 shadow-sm">
                <Pickaxe className="size-5" />
              </span>
              <div>
                <p className="text-sm font-semibold tracking-tight">MineOps AI</p>
                <p className="text-xs text-muted-foreground">
                  Coal hauling, fleet &amp; fuel operations MIS
                </p>
              </div>
            </div>
            <h1 className="font-heading text-2xl font-semibold tracking-tight sm:text-3xl">
              Demo access — choose a field role
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
              One click signs you in as a demo persona. Permissions are enforced
              server-side and every action is written to the audit log. This is
              passwordless demo SSO for a portfolio dataset; production would use
              your identity provider with the same RBAC model.
            </p>
          </div>
          {user ? (
            <Button asChild variant="outline" size="sm">
              <Link href="/">
                Continue as {user.name}
                <ArrowRightIcon />
              </Link>
            </Button>
          ) : null}
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
            <Loader2Icon className="size-4 animate-spin" />
            Loading demo personas…
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-3">
            {personas.map((persona) => {
              const Icon = ROLE_ICONS[persona.role] ?? HardHatIcon;
              const isBusy = busyId === persona.id;
              return (
                <Card key={persona.id} className="flex flex-col">
                  <CardHeader className="gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex size-9 items-center justify-center rounded-lg bg-amber-500/15 text-amber-800 dark:text-amber-300">
                        <Icon className="size-4" />
                      </span>
                      <Badge
                        variant="outline"
                        className="border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                      >
                        {ROLE_LABELS[persona.role]}
                      </Badge>
                    </div>
                    <div>
                      <CardTitle className="text-base">{persona.name}</CardTitle>
                      <CardDescription>{persona.title}</CardDescription>
                    </div>
                  </CardHeader>
                  <CardContent className="flex flex-1 flex-col gap-4">
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {persona.roleDescription}
                    </p>
                    <p className="font-mono text-[11px] text-muted-foreground">
                      {persona.email}
                    </p>
                    <Button
                      type="button"
                      className="mt-auto w-full"
                      disabled={busyId !== null}
                      onClick={() => void signIn(persona)}
                    >
                      {isBusy ? (
                        <Loader2Icon className="animate-spin" />
                      ) : (
                        <ArrowRightIcon />
                      )}
                      Continue as {persona.name.split(" ")[0]}
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        {!loading && personas.length === 0 ? (
          <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
            No demo personas found. Run <code className="font-mono">npm run db:seed</code>{" "}
            to seed the database.
          </p>
        ) : null}

        <p className="text-center text-xs text-muted-foreground">
          Seeded demo dataset · fictional site · no real company data · RBAC
          demo-protected with signed HTTP-only sessions
        </p>
      </div>
    </main>
  );
}
