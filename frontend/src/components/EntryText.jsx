import { useState } from "react";
import { authFetch } from "../auth/authService";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";

/** Edit an entry's words and read what it said before. Keyed by entry id. */
export default function EntryText({ entry, onSaved }) {
  const [text, setText] = useState(null); // null when not editing
  const [versions, setVersions] = useState(null); // null when hidden
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    setStatus("Saving…");
    try {
      const res = await authFetch(`${API}/entries/${entry.id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: text }),
      });
      if (!res.ok) throw new Error();
      setStatus("Saved. The earlier wording is kept.");
      setText(null);
      setVersions(null);
      onSaved({
        ...entry, content: text, excerpt: text.slice(0, 280),
        extraction_status: "pending", extraction_failed: false, edited_at: new Date().toISOString(),
      });
    } catch {
      setStatus("Couldn’t save. Your text is still here.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleVersions() {
    if (versions) return setVersions(null);
    try {
      const res = await authFetch(`${API}/entries/${entry.id}/versions`);
      if (!res.ok) throw new Error();
      setVersions(await res.json());
      setStatus("");
    } catch {
      setStatus("Couldn’t load earlier versions.");
    }
  }

  return (
    <div className="mb-3 flex flex-col gap-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        {text === null && (
          <Button type="button" variant="ghost" size="sm" onClick={() => { setText(entry.content); setStatus(""); }}>
            Edit
          </Button>
        )}
        {entry.edited_at && (
          <Button type="button" variant="ghost" size="sm" aria-expanded={!!versions} onClick={toggleVersions}>
            Earlier versions
          </Button>
        )}
        <span role="status" className="text-muted-foreground">{status}</span>
      </div>
      {text !== null && (
        <>
          <Textarea aria-label="Entry text" rows={10} value={text} onChange={e => setText(e.target.value)} />
          <div className="flex gap-2">
            <Button type="button" disabled={busy || !text.trim() || text === entry.content} onClick={save}>
              Save changes
            </Button>
            <Button type="button" variant="outline" disabled={busy} onClick={() => setText(null)}>Cancel</Button>
          </div>
        </>
      )}
      {versions?.map(v => (
        <div key={v.replaced_at} className="rounded-sm border border-border p-3">
          <p className="mb-1 text-muted-foreground">Replaced on {new Date(v.replaced_at).toLocaleString()}</p>
          <p className="whitespace-pre-wrap">{v.content}</p>
        </div>
      ))}
    </div>
  );
}
