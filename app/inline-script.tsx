"use client";

/**
 * Emits an inline script that runs during HTML parsing on the server render,
 * and is inert when React renders it on the client (dev warning-free).
 */
export default function InlineScript({ html }: { html: string }) {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
