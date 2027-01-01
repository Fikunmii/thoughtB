import { useEffect, useState } from "react";
import { authFetch } from "../auth/authService";
import EvidenceQuote from "@/components/EvidenceQuote";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";
const TOUCH = "max-md:min-h-11";

const get = path => authFetch(`${API}${path}`).then(res => res.ok ? res.json() : Promise.reject());

/** Duplicate concepts (the user decides) and ideas that keep coming back. */
export default function Consolidation({ onOpen }) {
  const [merges, setMerges] = useState([]);
  const [ideas, setIdeas] = useState([]);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    get("/memory/merges").then(d => setMerges(d.merges || [])).catch(() => setStatus("Couldn’t load suggestions."));
  }, [version]);

  useEffect(() => {
    get("/memory/recurring").then(d => setIdeas(d.ideas || [])).catch(() => setStatus("Couldn’t load recurring ideas."));
  }, [version]);

  async function send(path, method, body) {
    setBusy(true);
    setStatus("");
    try {
      const res = await authFetch(`${API}${path}`, {
        method, headers: { "Content-Type": "application/json" },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      if (res.status === 402) return;
      if (!res.ok) throw new Error();
      const data = await res.json();
      if (data.added === 0) setStatus("No new duplicates found.");
      setVersion(v => v + 1);
    } catch {
      setStatus("Couldn’t save that. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const act = (key, label, onClick) => (
    <Button key={key} type="button" variant="outline" size="sm" className={TOUCH} disabled={busy} onClick={onClick}>{label}</Button>
  );

  return (
    <>
      <section aria-labelledby="memory-merges" className="flex flex-col gap-2">
        <h2 id="memory-merges" className="text-lg font-medium text-foreground">Possible duplicate concepts</h2>
        <p className="text-sm text-muted-foreground">
          Merging can’t be undone here. Your entries don’t change, and anything you rejected stays rejected.
        </p>
        <ul className="divide-y divide-border">
          {merges.map(m => (
            <li key={m.id} className="flex flex-col gap-2 py-4">
              <p className="text-base text-foreground">{m.a} and {m.b}</p>
              <p className="text-sm text-muted-foreground">Suggested because of {m.reason}.</p>
              <div className="flex flex-wrap gap-2">
                {[m.a, m.b].map(name => act(name, `Merge as “${name}”`,
                  () => send(`/memory/merges/${m.id}`, "PUT", { action: "confirm", keep: name })))}
                <Button type="button" variant="ghost" size="sm" className={TOUCH} disabled={busy}
                  onClick={() => send(`/memory/merges/${m.id}`, "PUT", { action: "reject" })}>Keep separate</Button>
              </div>
            </li>
          ))}
        </ul>
        <div>{act("find", "Find duplicates", () => send("/memory/merges/find", "POST"))}</div>
        <p role="status" className="text-sm text-muted-foreground">{status}</p>
      </section>

      {ideas.length > 0 && (
        <section aria-labelledby="memory-ideas" className="flex flex-col gap-2">
          <h2 id="memory-ideas" className="text-lg font-medium text-foreground">Ideas you return to</h2>
          <ul className="divide-y divide-border">
            {ideas.map(idea => (
              <li key={idea.entries.map(e => e.entry_id).join()} className="flex flex-col gap-2 py-4">
                <Badge variant="outline">Grouped automatically · unreviewed</Badge>
                {idea.entries.map(e => (
                  <EvidenceQuote key={e.entry_id} quote={e.quote} date={e.date} onOpen={() => onOpen(e.entry_id)} />
                ))}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
