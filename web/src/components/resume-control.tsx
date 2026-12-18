"use client";

import { useId, useRef, useState } from "react";
import type { DashboardUnit } from "@/lib/catalog/dashboard";
import { formatResumePosition, parseResumeTimestamp } from "@/lib/progress/local-progress";
import styles from "./resume-control.module.css";

export function ResumeControl({ unit, seconds, disabled, onSave }: {
  unit: DashboardUnit; seconds?: number; disabled?: boolean;
  onSave: (unit: DashboardUnit, seconds: number) => Promise<void>;
}) {
  const id = useId();
  const details = useRef<HTMLDetailsElement>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  return <details ref={details} className={styles.control} onClick={(event) => event.stopPropagation()}>
    <summary>{seconds === undefined ? "Save progress" : `Stopped at ${formatResumePosition(seconds)}`}</summary>
    <form onSubmit={async (event) => {
      event.preventDefault();
      if (saving || disabled) return;
      const value = new FormData(event.currentTarget).get("position");
      setError(""); setSaving(true);
      try {
        await onSave(unit, parseResumeTimestamp(String(value)));
        if (details.current) details.current.open = false;
      } catch (error) { setError(error instanceof Error ? error.message : "Unable to save progress."); }
      finally { setSaving(false); }
    }}>
      <label htmlFor={id}>Where did you stop?</label>
      <input key={seconds} id={id} name="position" defaultValue={seconds === undefined ? "" : formatResumePosition(seconds)} placeholder="40:00" required aria-describedby={`${id}-hint`} disabled={disabled || saving} />
      <small id={`${id}-hint`}>Minutes, mm:ss, or hh:mm:ss</small>
      <button type="submit" disabled={disabled || saving}>{saving ? "Saving…" : "Save position"}</button>
      {error && <p role="alert">{error}</p>}
    </form>
  </details>;
}
