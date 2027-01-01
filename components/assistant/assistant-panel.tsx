"use client";

import {
  ChevronRightIcon,
  MessageSquareTextIcon,
  RotateCcwIcon,
  XIcon,
} from "lucide-react";
import AskThread from "@/components/assistant/ask-thread";
import GuidePanel from "@/components/assistant/guide-panel";
import { useAssistant } from "@/components/assistant/assistant-provider";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export default function AssistantPanel() {
  const {
    open,
    openPanel,
    closePanel,
    dockedViewport,
    messages,
    sending,
    ask,
    reset,
    mode,
    setMode,
    contextLabel,
    suggestions,
  } = useAssistant();
  const hasUserMessages = messages.some((message) => message.role === "user");

  if (!open) {
    return (
      <button
        type="button"
        onClick={openPanel}
        aria-label="Open Tanya Ops assistant"
        aria-controls="assistant-panel"
        aria-expanded={false}
        title="Tanya Ops (⌘J)"
        data-print-hide
        className="fixed inset-y-0 right-0 z-30 hidden w-11 cursor-pointer flex-col items-center gap-3 rounded-none border-0 border-l border-sidebar-border bg-card px-0 pt-5 text-muted-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none md:flex"
      >
        <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-amber-500/15 text-amber-800 dark:text-amber-300">
          <MessageSquareTextIcon className="size-4" />
        </span>
        <span className="shrink-0 text-[11.5px] leading-none font-medium tracking-[0.01em] [writing-mode:vertical-rl]">
          Tanya Ops
        </span>
        <span className="mt-auto flex flex-col items-center pb-5">
          <kbd className="rounded-[4px] border bg-muted px-1.5 py-1 font-mono text-[10px] leading-none text-muted-foreground">
            ⌘J
          </kbd>
        </span>
      </button>
    );
  }

  const docked = dockedViewport;

  return (
    <>
      {!docked ? (
        <button
          type="button"
          aria-label="Close Tanya Ops assistant"
          tabIndex={-1}
          data-print-hide
          onClick={closePanel}
          className="fixed inset-0 z-[39] cursor-default bg-black/40"
        />
      ) : null}
      <aside
        id="assistant-panel"
        role="dialog"
        aria-modal={docked ? undefined : true}
        aria-label="Tanya Ops assistant"
        data-docked={docked ? "true" : undefined}
        className={cn(
          "fixed inset-y-0 right-0 z-40 flex flex-col border-l bg-card",
          docked
            ? "w-[380px] shadow-none"
            : "w-full shadow-2xl sm:w-[400px]"
        )}
      >
        <header className="flex items-center gap-2 border-b px-3.5 py-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-amber-500/15 text-amber-800 dark:text-amber-300">
            <MessageSquareTextIcon className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13.5px] leading-tight font-semibold">
              Tanya Ops
            </p>
            <p className="mt-0.5 truncate text-[11px] leading-tight text-muted-foreground">
              {mode === "guide" ? "Page guide" : `Context: ${contextLabel}`}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <div
              role="group"
              aria-label="Assistant panel mode"
              className="flex items-center gap-0.5 rounded-md border p-0.5"
            >
              <Button
                type="button"
                size="xs"
                variant={mode === "ask" ? "default" : "ghost"}
                aria-pressed={mode === "ask"}
                className="h-6 px-2 text-[11px]"
                onClick={() => setMode("ask")}
              >
                Tanya
              </Button>
              <Button
                type="button"
                size="xs"
                variant={mode === "guide" ? "default" : "ghost"}
                aria-pressed={mode === "guide"}
                className="h-6 px-2 text-[11px]"
                onClick={() => setMode("guide")}
              >
                Panduan
              </Button>
            </div>
            {mode === "ask" && hasUserMessages ? (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="New conversation"
                title="New conversation"
                disabled={sending}
                onClick={reset}
              >
                <RotateCcwIcon />
              </Button>
            ) : null}
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Close Tanya Ops assistant"
              title="Close (⌘J)"
              onClick={closePanel}
            >
              <ChevronRightIcon className="hidden md:block" />
              <XIcon className="md:hidden" />
            </Button>
          </div>
        </header>

        {mode === "guide" ? (
          <GuidePanel />
        ) : (
          <AskThread
            messages={messages}
            sending={sending}
            suggestions={suggestions}
            onAsk={(question) => {
              void ask(question);
            }}
          />
        )}
      </aside>
    </>
  );
}
