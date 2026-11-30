"use client";

import { useState } from "react";
import { useRouter } from "@/i18n/navigation";

export interface StatusOption {
  value: string;
  label: string;
  /** Rendered but not selectable (e.g. order statuses already passed). */
  disabled?: boolean;
}

interface StatusSelectProps {
  /** Admin API endpoint for this record, e.g. /api/admin/orders/<id>. */
  endpoint: string;
  /** The status as last rendered by the server. */
  current: string;
  options: StatusOption[];
  /** Accessible name for the select. */
  label: string;
  updatedText: string;
  errorText: string;
  testId?: string;
}

/**
 * Admin status picker (Phase 2): PATCHes the admin API on change,
 * then router.refresh() re-renders the server list with the stored
 * value. A failure reverts the select and shows the error inline —
 * the panel never displays a status the server didn't accept.
 */
export function StatusSelect({
  endpoint,
  current,
  options,
  label,
  updatedText,
  errorText,
  testId,
}: StatusSelectProps) {
  const router = useRouter();
  const [value, setValue] = useState(current);
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<"ok" | "error" | null>(null);

  // After a successful save + refresh, the server sends the new
  // status down as `current` — adopt it as the select's value
  // (render-time adjustment, the React-docs pattern for prop sync).
  const [syncedFrom, setSyncedFrom] = useState(current);
  if (current !== syncedFrom) {
    setSyncedFrom(current);
    setValue(current);
  }

  async function onChange(next: string) {
    setValue(next);
    setFeedback(null);
    setPending(true);
    try {
      const response = await fetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      if (!response.ok) throw new Error(`PATCH failed: ${response.status}`);
      setFeedback("ok");
      router.refresh();
    } catch {
      setValue(current);
      setFeedback("error");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <select
        aria-label={label}
        data-testid={testId}
        value={value}
        disabled={pending}
        onChange={(event) => void onChange(event.target.value)}
        className="w-fit rounded-full border border-border bg-background px-3.5 py-2 text-sm font-medium text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value} disabled={option.disabled}>
            {option.label}
          </option>
        ))}
      </select>
      {feedback === "ok" ? (
        <p aria-live="polite" className="text-xs text-muted-foreground">
          {updatedText}
        </p>
      ) : null}
      {feedback === "error" ? (
        <p role="alert" className="text-xs font-medium text-destructive">
          {errorText}
        </p>
      ) : null}
    </div>
  );
}
