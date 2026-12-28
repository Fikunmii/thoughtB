import { useEffect, useState } from "react";
import { authFetch } from "../auth/authService";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";
const SOON = 14;
const TOUCH = "max-md:min-h-11";
const longDate = day => new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { dateStyle: "medium" });
const away = days => days === 0 ? "Today" : days === 1 ? "Tomorrow" : `In ${days} days`;

/**
 * Dates the user asked to remember. With personId it shows that person's only.
 * With soonOnly (Home) it shows what falls in the next two weeks, or nothing.
 */
export default function DateReminders({ personId, soonOnly = false }) {
  const [dates, setDates] = useState([]);
  const [form, setForm] = useState({ title: "", date: "", repeat: "yearly", email: false });
  const [deleting, setDeleting] = useState(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    authFetch(`${API}/dates`)
      .then(res => res.ok ? res.json() : Promise.reject())
      .then(data => setDates(data.dates || []))
      .catch(() => setStatus("Couldn’t load your dates. Try again."));
  }, [version]);

  async function run(url, method, body, done) {
    setBusy(true);
    try {
      const res = await authFetch(url, {
        method, headers: { "Content-Type": "application/json" },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      if (!res.ok) throw new Error();
      setStatus(done);
      setDeleting(null);
      if (body) setForm({ title: "", date: "", repeat: "yearly", email: false });
      setVersion(v => v + 1);
    } catch {
      setStatus("That didn’t work. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const shown = dates.filter(d => (!personId || d.person_id === personId)
    && (!soonOnly || (d.days !== null && d.days <= SOON)));
  if (soonOnly && !shown.length) return null;
  const set = key => e => setForm(f => ({ ...f, [key]: e.target.value }));

  return (
    <Card className="mb-6">
      <CardHeader>
        <CardTitle>{soonOnly ? "Coming up" : "Your dates"}</CardTitle>
        {!soonOnly && <CardDescription>Birthdays, promises and days you don’t want to miss.</CardDescription>}
      </CardHeader>
      <ul className="divide-y divide-border">
        {shown.map(d => (
          <li key={d.id} className="flex flex-wrap items-center gap-2 py-3">
            <span className="text-base text-foreground">{d.title}</span>
            <span className="text-sm text-muted-foreground">
              {d.person && !personId ? `${d.person} · ` : ""}{longDate(d.next || d.date)}
            </span>
            {d.days !== null && d.days <= SOON && <Badge variant="info">{away(d.days)}</Badge>}
            {!soonOnly && (deleting === d.id ? (
              <>
                <Button type="button" variant="destructive" size="sm" className={TOUCH} disabled={busy}
                  onClick={() => run(`${API}/dates/${d.id}`, "DELETE", null, "Deleted")}>Delete</Button>
                <Button type="button" variant="ghost" size="sm" className={TOUCH} onClick={() => setDeleting(null)}>Keep</Button>
              </>
            ) : (
              <Button type="button" variant="ghost" size="sm" className={TOUCH} onClick={() => setDeleting(d.id)}>Delete</Button>
            ))}
          </li>
        ))}
      </ul>
      {!soonOnly && (
        <>
          <div className="grid gap-2 sm:grid-cols-3">
            <label className="flex flex-col gap-1 text-sm text-muted-foreground">What is it?
              <Input className="max-md:h-11" value={form.title} maxLength={120} onChange={set("title")} /></label>
            <label className="flex flex-col gap-1 text-sm text-muted-foreground">Date
              <Input type="date" className="max-md:h-11" value={form.date} onChange={set("date")} /></label>
            <label className="flex flex-col gap-1 text-sm text-muted-foreground">How often
              <select className="h-9 max-md:h-11 rounded-input border border-input bg-background px-2 text-sm text-foreground"
                value={form.repeat} onChange={set("repeat")}>
                <option value="yearly">Every year</option><option value="once">Once</option>
              </select></label>
          </div>
          <label className="flex min-h-11 items-center gap-2 text-sm text-muted-foreground">
            <input type="checkbox" checked={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.checked }))} />
            Also email me on the day
          </label>
          <Button type="button" variant="outline" className={`self-start ${TOUCH}`}
            disabled={busy || !form.title.trim() || !form.date}
            onClick={() => run(`${API}/dates`, "POST", { ...form, person_id: personId }, "Saved")}>Add date</Button>
        </>
      )}
      <p role="status" className="text-sm text-muted-foreground">{status}</p>
    </Card>
  );
}
