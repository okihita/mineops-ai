"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Loader2Icon, SendIcon, SparklesIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { intentLabel } from "@/lib/ops-assistant";
import type { AssistantMessage } from "@/components/assistant/assistant-provider";

export default function AskThread({
  messages,
  sending,
  suggestions,
  onAsk,
}: {
  messages: AssistantMessage[];
  sending: boolean;
  suggestions: string[];
  onAsk: (question: string) => void;
}) {
  const [input, setInput] = useState("");
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const hasUserMessages = messages.some((message) => message.role === "user");

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages, sending]);

  function submit() {
    const question = input.trim();
    if (!question || sending) return;
    setInput("");
    onAsk(question);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4">
        {messages.map((message) =>
          message.role === "user" ? (
            <div key={message.id} className="flex justify-end">
              <div className="max-w-[85%] rounded-lg rounded-br-sm bg-primary px-3.5 py-2.5 text-[13px] leading-relaxed text-primary-foreground">
                {message.text}
              </div>
            </div>
          ) : (
            <div key={message.id} className="flex gap-2.5">
              <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md bg-amber-500/15 text-amber-800 dark:text-amber-300">
                <SparklesIcon className="size-3.5" />
              </span>
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold">Tanya Ops</span>
                  {message.intent ? (
                    <Badge
                      variant="outline"
                      className="px-1.5 py-0 text-[10px]"
                    >
                      {intentLabel(message.intent)}
                    </Badge>
                  ) : null}
                </div>
                <div
                  className={
                    message.error
                      ? "rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-[13px] leading-relaxed text-destructive"
                      : "text-[13px] leading-[1.6]"
                  }
                >
                  <FormattedText text={message.text} />
                </div>
                {message.scopeLabel ? (
                  <p className="text-[10.5px] leading-snug text-muted-foreground">
                    {message.scopeLabel}
                  </p>
                ) : null}
                {message.actions && message.actions.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {message.actions.map((action) => (
                      <Button
                        key={`${action.href}-${action.label}`}
                        asChild
                        variant="outline"
                        size="sm"
                        className="h-auto px-2.5 py-1.5 text-[11.5px]"
                      >
                        <Link href={action.href}>{action.label} →</Link>
                      </Button>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
          )
        )}

        {sending ? (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2Icon className="size-3.5 animate-spin" />
            Checking the shift dataset…
          </div>
        ) : null}

        {!sending && !hasUserMessages && suggestions.length > 0 ? (
          <div className="space-y-1.5 pt-1">
            <p className="text-[10.5px] font-medium tracking-wide text-muted-foreground uppercase">
              Suggested questions
            </p>
            <div className="divide-y overflow-hidden rounded-lg border bg-muted/20">
              {suggestions.slice(0, 4).map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => onAsk(suggestion)}
                  className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2.5 text-left text-[12.5px] transition-colors hover:bg-muted"
                >
                  <span className="min-w-0 truncate">{suggestion}</span>
                  <span aria-hidden="true" className="text-muted-foreground">
                    →
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <div ref={bottomRef} />
      </div>

      <div className="border-t px-3.5 py-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="flex gap-2"
        >
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about fuel, idle, trips…"
            aria-label="Ask Tanya Ops"
            className="flex-1"
          />
          <Button
            type="submit"
            size="icon"
            disabled={!input.trim() || sending}
            aria-label="Send question"
          >
            {sending ? (
              <Loader2Icon className="animate-spin" />
            ) : (
              <SendIcon />
            )}
          </Button>
        </form>
        <p className="mt-1.5 text-center text-[10.5px] text-muted-foreground">
          Enter to send · read-only, computed from the current demo data
        </p>
      </div>
    </div>
  );
}

function FormattedText({ text }: { text: string }) {
  const rawLines = text.split("\n");
  const blocks: Array<{ kind: "p" | "ul" | "ol"; items: string[] }> = [];

  for (const rawLine of rawLines) {
    const line = rawLine.trim();
    if (!line) {
      blocks.push({ kind: "p", items: [] });
      continue;
    }
    const ulMatch = line.match(/^(?:[-*•])\s+(.*)$/);
    if (ulMatch) {
      const last = blocks[blocks.length - 1];
      if (last && last.kind === "ul") last.items.push(ulMatch[1]);
      else blocks.push({ kind: "ul", items: [ulMatch[1]] });
      continue;
    }
    const olMatch = line.match(/^\d+\.\s+(.*)$/);
    if (olMatch) {
      const last = blocks[blocks.length - 1];
      if (last && last.kind === "ol") last.items.push(olMatch[1]);
      else blocks.push({ kind: "ol", items: [olMatch[1]] });
      continue;
    }
    const last = blocks[blocks.length - 1];
    if (last && last.kind === "p") {
      last.items.push(line);
    } else {
      blocks.push({ kind: "p", items: [line] });
    }
  }

  const nonEmpty = blocks.filter((block) => block.items.length > 0);
  if (nonEmpty.length === 0) return null;

  return (
    <div className="space-y-2">
      {nonEmpty.map((block, blockIndex) => {
        if (block.kind === "ul") {
          return (
            <ul
              key={blockIndex}
              className="list-disc space-y-1 pl-4 marker:text-muted-foreground"
            >
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex}>{renderInline(item)}</li>
              ))}
            </ul>
          );
        }
        if (block.kind === "ol") {
          return (
            <ol
              key={blockIndex}
              className="list-decimal space-y-1 pl-4 marker:text-muted-foreground"
            >
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex}>{renderInline(item)}</li>
              ))}
            </ol>
          );
        }
        return (
          <p key={blockIndex}>
            {block.items.map((line, lineIndex) => (
              <span key={lineIndex}>
                {lineIndex > 0 ? <br /> : null}
                {renderInline(line)}
              </span>
            ))}
          </p>
        );
      })}
    </div>
  );
}

function renderInline(text: string): ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`\n]+`)/g);
  return tokens.map((token, index) => {
    if (!token) return null;
    if (token.startsWith("**") && token.endsWith("**") && token.length > 4) {
      return (
        <strong key={index} className="font-semibold">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith("`") && token.endsWith("`") && token.length > 2) {
      return (
        <code
          key={index}
          className="rounded border bg-muted px-1 py-px font-mono text-[11.5px]"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    return <span key={index}>{token}</span>;
  });
}
