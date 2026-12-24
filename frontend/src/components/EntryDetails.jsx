import { useState } from "react";
import { authFetch } from "../auth/authService";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";
const AUTHORS = [["self", "I wrote it"], ["mixed", "Partly me"], ["other", "Someone else"]];
const DOMAINS = ["", "work", "family", "health", "money", "faith", "other"];
const SELECT = "h-9 max-md:h-11 rounded-input border border-input bg-background px-2 text-sm text-foreground";
const names = text => text.split(",").map(s => s.trim()).filter(Boolean);

/** When an entry was written, who wrote it and who it concerns. Keyed by entry id. */
export default function EntryDetails({ entry, onSaved }) {
  const dateKnown = entry.date_source !== "unknown";
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    date: dateKnown ? (entry.created_at || "").slice(0, 10) : "",
    authorship: entry.authorship || "self",
    domain: entry.domain || "",
    about: (entry.about || []).join(", "),
    to: (entry.addressed_to || []).join(", "),
  });
  const [status, setStatus] = useState("");
  const set = key => e => setForm(f => ({ ...f, [key]: e.target.value }));
  const failed = entry.extraction_status === "failed" || entry.extraction_failed;
  const waiting = !failed && entry.extraction_status === "pending";

  async function save() {
    setStatus("Saving…");
    const body = {
      authorship: form.authorship, domain: form.domain,
      about: names(form.about), addressed_to: names(form.to),
    };
    const oldDate = dateKnown ? (entry.created_at || "").slice(0, 10) : "";
    if (form.date && form.date !== oldDate) body.written_at = form.date;
    try {
      const res = await authFetch(`${API}/entries/${entry.id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error();
      setStatus("Saved");
      onSaved({
        ...entry, authorship: body.authorship, domain: body.domain,
        about: body.about, addressed_to: body.addressed_to,
        ...(body.written_at ? { created_at: body.written_at, date_source: "stated" } : {}),
      });
    } catch {
      setStatus("Couldn’t save. Try again.");
    }
  }

  async function retry() {
    try {
      const res = await authFetch(`${API}/entries/${entry.id}/reprocess`, { method: "POST" });
      setStatus(res.ok ? "Queued for processing" : "Couldn’t retry. Try again.");
    } catch {
      setStatus("Couldn’t retry. Try again.");
    }
  }

  return (
    <div className="mb-4 flex flex-col gap-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        {!dateKnown && <Badge variant="warning">Date unknown</Badge>}
        {form.authorship !== "self" && <Badge variant="outline">Not all your words</Badge>}
        {failed && <Badge variant="destructive">Not processed</Badge>}
        {waiting && <Badge variant="info">Waiting to be processed</Badge>}
        {(failed || waiting) && <Button type="button" variant="outline" size="sm" className="max-md:min-h-11" onClick={retry}>Retry</Button>}
        <Button type="button" variant="ghost" size="sm" className="max-md:min-h-11" aria-expanded={open} onClick={() => setOpen(v => !v)}>
          Details
        </Button>
        <span role="status" className="text-muted-foreground">{status}</span>
      </div>
      {open && (
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-muted-foreground">Written on
            <Input className="max-md:h-11" type="date" value={form.date} onChange={set("date")} /></label>
          <label className="flex flex-col gap-1 text-muted-foreground">Author
            <select className={SELECT} value={form.authorship} onChange={set("authorship")}>
              {AUTHORS.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
            </select></label>
          <label className="flex flex-col gap-1 text-muted-foreground">About (comma separated)
            <Input className="max-md:h-11" value={form.about} onChange={set("about")} /></label>
          <label className="flex flex-col gap-1 text-muted-foreground">Addressed to
            <Input className="max-md:h-11" value={form.to} onChange={set("to")} /></label>
          <label className="flex flex-col gap-1 text-muted-foreground">Area of life
            <select className={SELECT} value={form.domain} onChange={set("domain")}>
              {DOMAINS.map(v => <option key={v} value={v}>{v || "Not set"}</option>)}
            </select></label>
          <Button type="button" variant="outline" className="self-end justify-self-start max-md:min-h-11" onClick={save}>Save details</Button>
        </div>
      )}
    </div>
  );
}
