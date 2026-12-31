"use client";

import { MessageSquareTextIcon } from "lucide-react";
import { useAssistant } from "@/components/assistant/assistant-provider";
import { Button } from "@/components/ui/button";

export default function AssistantTrigger() {
  const { open, openPanel } = useAssistant();

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="md:hidden"
      onClick={openPanel}
      aria-label="Open Tanya Ops assistant"
      aria-expanded={open}
      aria-controls="assistant-panel"
    >
      <MessageSquareTextIcon />
      Tanya
    </Button>
  );
}
