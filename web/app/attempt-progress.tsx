"use client";
import {useText} from "./language";

import { useState } from "react";
import { Check, ArrowDownToLine } from "lucide-react";
import styles from "./attempt-progress.module.css";

function readDraft(key: string, count: number): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    if (Array.isArray(saved)) {
      return Array.from({length: count}, (_, i) =>
        typeof saved[i] === "string" ? saved[i] : "");
    }
  } catch {
    // Invalid drafts and restricted storage must not block an attempt.
  }
  return [];
}

export function useAttemptDraft(key: string, count: number, editable: boolean) {
  const [answers, setAnswers] = useState(() => editable ? readDraft(key, count) : []);
  const [storageFailed, setStorageFailed] = useState(false);
  const missing = Array.from({length: count}, (_, i) => i)
    .filter(i => !answers[i]?.trim());

  function update(index: number, value: string) {
    const next = answers.slice();
    next[index] = value;
    setAnswers(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setStorageFailed(false);
    } catch {
      setStorageFailed(true);
    }
  }

  function clear() {
    try {
      localStorage.removeItem(key);
    } catch {
      // The submitted server record takes precedence over local storage.
    }
  }

  return {answers, missing, update, clear, storageFailed};
}

export function focusTask(index: number) {
  const card = document.getElementById("task-" + index);
  card?.querySelector<HTMLElement>("input, textarea")?.focus({preventScroll:true});
  card?.scrollIntoView({block:"start"});
}

export function AttemptProgress({count, missing, storageFailed}: {
  count: number;
  missing: number[];
  storageFailed: boolean;
}) {
 const tr=useText();
  const remaining = new Set(missing);
  return (
    <nav aria-label={tr("Task navigation")} className={styles.panel}>
      <div className={styles.summary}>
        <strong aria-live="polite">{count - missing.length} {tr("of")} {count} {tr("answered")}</strong>
        {missing.length > 0 && (
          <button type="button" onClick={()=>focusTask(missing[0])}>
            {tr("First blank")} <ArrowDownToLine size={15} aria-hidden />
          </button>
        )}
      </div>
      <progress aria-label={tr("Answer progress")} value={count - missing.length} max={count} />
      <div className={styles.numbers}>
        {Array.from({length:count}, (_,i) => (
          <button type="button" key={i} onClick={()=>focusTask(i)}
            data-complete={!remaining.has(i)}
            aria-label={`${tr("Task")} ${i+1}, ${remaining.has(i) ? tr("unanswered") : tr("answered")}`}>
            {i+1}{!remaining.has(i) && <Check size={12} aria-hidden />}
          </button>
        ))}
      </div>
      {storageFailed && <p role="alert">{tr("This browser cannot save your draft. Keep this tab open until you submit.")}</p>}
    </nav>
  );
}
