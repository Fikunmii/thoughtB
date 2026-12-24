import { useState } from "react";
import { authFetch } from "../auth/authService";
import { Button } from "@/components/ui/button";
import WritingSurface from "@/components/WritingSurface";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";

/** Edit an entry's words and read what it said before. Keyed by entry id. */
export default function EntryText({ entry, onSaved, onEditingChange }) {
  const [text, setTextState] = useState(null); // null when not editing
  // The parent hides the read-only copy while the editor is open
  const setText = value => { setTextState(value); onEditingChange(value !== null); };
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
          <Button type="button" variant="ghost" size="sm" className="max-md:min-h-11" onClick={() => { setText(entry.content); setStatus(""); }}>
            Edit
          </Button>
        )}
        {entry.edited_at && (
          <Button type="button" variant="ghost" size="sm" className="max-md:min-h-11" aria-expanded={!!versions} onClick={toggleVersions}>
            Earlier versions
          </Button>
        )}
        <span role="status" className="text-muted-foreground">{status}</span>
      </div>
      {text !== null && (
        <WritingSurface
          className="h-96"
          header="Editing"
          aria-label="Entry text"
          value={text}
          onChange={e => setTextState(e.target.value)}
          footer={
            <>
              <Button type="button" variant="ghost" className="max-md:min-h-11" disabled={busy} onClick={() => setText(null)}>
                Cancel
              </Button>
              <Button type="button" className="max-md:min-h-11" disabled={busy || !text.trim() || text === entry.content} onClick={save}>
                Save changes
              </Button>
            </>
          }
        />
      )}
      {versions && (
        <ul className="mx-auto w-full max-w-[70ch] divide-y divide-border">
          {versions.map(v => (
            <li key={v.replaced_at} className="py-3">
              <p className="mb-1 text-xs text-muted-foreground">Replaced on {new Date(v.replaced_at).toLocaleString()}</p>
              <p className="whitespace-pre-wrap font-editorial text-lg leading-relaxed">{v.content}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
