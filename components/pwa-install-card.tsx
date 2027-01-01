"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckIcon,
  CloudUploadIcon,
  DownloadIcon,
  ShareIcon,
  SmartphoneIcon,
  WifiOffIcon,
} from "lucide-react";
import { toast } from "sonner";
import { useOps } from "@/components/ops-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useOnline } from "@/lib/use-online";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

export default function PwaInstallCard() {
  const online = useOnline();
  const { queuedFieldChecks } = useOps();
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [installedEvent, setInstalledEvent] = useState(false);
  const [standalone, setStandalone] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(display-mode: standalone)");
    const syncDisplayMode = () => {
      const iosStandalone = (
        navigator as Navigator & { standalone?: boolean }
      ).standalone;
      setStandalone(media.matches || iosStandalone === true);
    };
    syncDisplayMode();
    media.addEventListener("change", syncDisplayMode);

    const handlePrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    const handleInstalled = () => {
      setInstalledEvent(true);
      setInstallPrompt(null);
      toast.success("MineOps AI installed", {
        description: "Offline P2H capture is ready on this device.",
      });
    };
    window.addEventListener("beforeinstallprompt", handlePrompt);
    window.addEventListener("appinstalled", handleInstalled);
    return () => {
      media.removeEventListener("change", syncDisplayMode);
      window.removeEventListener("beforeinstallprompt", handlePrompt);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  async function handleInstall() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === "accepted") {
      toast.success("Installing MineOps AI", {
        description: "Use the installed app icon for standalone access.",
      });
    } else {
      toast("Install dismissed", {
        description: "You can install later from this card.",
      });
    }
    setInstallPrompt(null);
  }

  const installed = standalone || installedEvent;
  const queued = queuedFieldChecks.length;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2 text-base">
          <SmartphoneIcon className="size-4" />
          Field-ready PWA
          <Badge variant="outline" className="text-[10px]">
            {installed
              ? "Installed app"
              : installPrompt
                ? "Installable on this device"
                : "Installable"}
          </Badge>
          <Badge variant="outline" className="text-[10px]">
            Offline P2H queue
          </Badge>
        </CardTitle>
        <CardDescription>
          Standalone app shell with offline field capture. P2H checks and
          compressed photos are held in this browser&rsquo;s IndexedDB when
          signal drops, then sync with a signed audit trail when you reconnect.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            onClick={() => void handleInstall()}
            disabled={!installPrompt || installed}
          >
            {installed ? <CheckIcon /> : <DownloadIcon />}
            {installed
              ? "Running as installed app"
              : installPrompt
                ? "Install MineOps AI"
                : "Use browser menu to install"}
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/field-checks">Open field checks</Link>
          </Button>
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            {online ? (
              <CloudUploadIcon className="size-3.5" />
            ) : (
              <WifiOffIcon className="size-3.5 text-amber-800 dark:text-amber-300" />
            )}
            {online ? "Online" : "Offline"} ·
            {queued === 0
              ? " no queued field checks"
              : ` ${queued} queued field check${queued === 1 ? "" : "s"} on this device`}
          </span>
        </div>
        <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-muted-foreground">
          <ShareIcon className="mt-0.5 size-3 shrink-0" />
          iPhone/iPad: Share → Add to Home Screen. Chrome/Edge/Android: menu →
          Install app. Offline drafts stay on this device until synced; the
          service worker never caches API data.
        </p>
      </CardContent>
    </Card>
  );
}
