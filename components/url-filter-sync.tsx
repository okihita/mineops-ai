"use client";

import { useEffect } from "react";

interface UrlFilterSyncProps {
  param: string;
  onApply: (value: string) => void;
}

/**
 * Applies a deep-linked filter query parameter after hydration so pages stay
 * statically renderable while palette results can open the workspace already
 * filtered to the chosen record.
 */
export default function UrlFilterSync({
  param,
  onApply,
}: UrlFilterSyncProps) {
  useEffect(() => {
    const value = new URLSearchParams(window.location.search).get(param);
    if (!value) return;
    const timer = window.setTimeout(() => onApply(value), 0);
    return () => window.clearTimeout(timer);
  }, [param, onApply]);
  return null;
}
