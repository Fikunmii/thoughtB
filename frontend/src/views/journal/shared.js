// Journal palette expressed as design tokens (see DESIGN.md). Do not add raw colors here.
export const C = {
  bg: "var(--background)", gold: "var(--primary)",
  goldFaint: "color-mix(in srgb, var(--primary) 10%, transparent)",
  goldMuted: "color-mix(in srgb, var(--primary) 50%, transparent)",
  text: "var(--foreground)", textMuted: "var(--muted-foreground)",
  border: "var(--border)", surface: "var(--card)",
  red: "var(--destructive)", green: "var(--success)",
};

export function parseDate(raw) {
  if (!raw) return null;
  const s = raw.replace(/(\.\d{3})\d+([+\-Z])/, "$1$2").replace(/(\.\d{3})\d+$/, "$1");
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

export function fmtDate(raw, opts) {
  const d = parseDate(raw);
  if (!d) return "—";
  return d.toLocaleDateString("en-US", opts || { month: "short", day: "numeric", year: "numeric" });
}

/**
 * Group entries the way ChatGPT groups chats:
 * Pinned, Today, Yesterday, Previous 7 days, Previous 30 days, then one group per month.
 * Input order (newest first) is preserved inside each group.
 */
export function groupJournalEntries(entries) {
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOf = (daysBack) => {
    const d = new Date(startToday);
    d.setDate(d.getDate() - daysBack);
    return d;
  };
  const yesterday = startOf(1);
  const week = startOf(7);
  const month = startOf(30);

  const pinned = entries.filter(e => e.pinned);
  const ordinary = entries.filter(e => !e.pinned);
  const groups = [];
  if (pinned.length) groups.push({ title: "Pinned", entries: pinned });

  const buckets = new Map();
  for (const entry of ordinary) {
    const date = parseDate(entry.created_at);
    let title = "Older";
    if (date && date >= startToday) title = "Today";
    else if (date && date >= yesterday) title = "Yesterday";
    else if (date && date >= week) title = "Previous 7 days";
    else if (date && date >= month) title = "Previous 30 days";
    else if (date) title = date.toLocaleDateString("en-US", { month: "long", year: "numeric" });

    if (!buckets.has(title)) buckets.set(title, []);
    buckets.get(title).push(entry);
  }
  for (const [title, grouped] of buckets) groups.push({ title, entries: grouped });
  return groups;
}
