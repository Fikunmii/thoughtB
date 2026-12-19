export const C = {
  bg: "#0f0e0b", gold: "#c8a96e", goldFaint: "rgba(200,169,110,0.10)",
  goldMuted: "rgba(200,169,110,0.5)", text: "#e8dcc8",
  textMuted: "rgba(232,220,200,0.5)", border: "rgba(180,140,80,0.18)",
  surface: "rgba(22,20,15,0.98)", red: "#c0392b", green: "#27ae60",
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
