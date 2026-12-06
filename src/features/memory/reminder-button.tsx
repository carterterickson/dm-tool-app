"use client";

import { useState } from "react";
import { buttonQuiet } from "@/components/ui/styles";
import { reminderIcs } from "./reminder";

/** "Remind me to prep" (F-04.09): downloads a calendar event with an alarm N days before. */
export function ReminderButton(props: { sessionId: string; title: string; date: string | null; prepPath: string; quizPath: string; prep: { done: number; total: number }; thin?: string[] }) {
  const [days, setDays] = useState(2);
  if (!props.date) return <p className="text-xs text-muted">Set a play date to get a prep reminder in your calendar.</p>;
  const download = () => {
    const origin = window.location.origin;
    const ics = reminderIcs({ uid: props.sessionId, title: props.title, date: props.date!, daysBefore: days, prepUrl: origin + props.prepPath, quizUrl: origin + props.quizPath, prep: props.prep, thin: props.thin });
    const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `${props.title.replace(/[^\w -]/g, "").slice(0, 60) || "session"}.ics` });
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <label htmlFor={`days-${props.sessionId}`} className="text-muted">Remind me</label>
      <select id={`days-${props.sessionId}`} value={days} onChange={(e) => setDays(Number(e.target.value))} className="min-h-11 sm:min-h-9 rounded-md border border-border bg-surface px-2">
        {[0, 1, 2, 3, 5, 7].map((d) => <option key={d} value={d}>{d === 0 ? "that morning" : `${d} day${d > 1 ? "s" : ""} before`}</option>)}
      </select>
      <button type="button" onClick={download} className={`${buttonQuiet} min-h-11`}>Add to calendar</button>
    </div>
  );
}
