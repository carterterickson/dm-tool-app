// Prep reminders (F-04.09) as a calendar file: free, no email service, works with
// Apple, Google and Outlook calendars. The alarm fires N days before the session.

const pad = (n: number) => String(n).padStart(2, "0");
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Fold lines at 75 octets as RFC 5545 asks (ASCII-safe approximation). */
function fold(line: string) {
  const out: string[] = [];
  let rest = line;
  while (rest.length > 74) {
    out.push(rest.slice(0, 74));
    rest = ` ${rest.slice(74)}`;
  }
  out.push(rest);
  return out.join("\r\n");
}

export function reminderIcs(input: {
  uid: string;
  title: string;
  /** Play date, YYYY-MM-DD. */
  date: string;
  daysBefore: number;
  prepUrl: string;
  quizUrl: string;
  prep: { done: number; total: number };
  thin?: string[];
  now?: Date;
}) {
  const [y, m, d] = input.date.split("-").map(Number);
  const start = `${y}${pad(m)}${pad(d)}`;
  const end = new Date(Date.UTC(y, m - 1, d + 1));
  const endStr = `${end.getUTCFullYear()}${pad(end.getUTCMonth() + 1)}${pad(end.getUTCDate())}`;
  const now = input.now ?? new Date();
  const stamp = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}00Z`;
  const days = Math.max(0, Math.min(14, Math.round(input.daysBefore)));
  const body = [
    `Prep: ${input.prep.done} of ${input.prep.total} steps ready.`,
    input.thin?.length ? `Thin notes: ${input.thin.slice(0, 5).join(", ")}.` : "",
    `Prep sheet: ${input.prepUrl}`,
    `5-minute memory quiz: ${input.quizUrl}`,
  ].filter(Boolean).join("\n");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//DM Tool//Prep reminder//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${input.uid}@dm-tool`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${start}`,
    `DTEND;VALUE=DATE:${endStr}`,
    `SUMMARY:${esc(input.title)}`,
    `DESCRIPTION:${esc(body)}`,
    `URL:${input.prepUrl}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${esc(`Prep for ${input.title}`)}`,
    // Date-only events start at midnight: 15 h before midnight is 9:00 the morning before.
    `TRIGGER:${days === 0 ? "PT9H" : `-P${days > 1 ? `${days - 1}D` : ""}T15H`}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}
