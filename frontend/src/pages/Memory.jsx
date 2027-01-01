import { useEffect, useState } from "react";
import { authFetch } from "../auth/authService";
import Consolidation from "@/components/Consolidation";
import EvidenceQuote from "@/components/EvidenceQuote";
import { Badge } from "@/components/ui/badge";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";

function title({ kind, key }) {
  if (kind !== "month") return key;
  return new Date(`${key}-15T12:00:00`).toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

/** Summaries of the user's own writing. Machine-written, so always marked unreviewed. */
export default function Memory({ onNavigate }) {
  const [items, setItems] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    authFetch(`${API}/memory/summaries`)
      .then(res => res.ok ? res.json() : Promise.reject())
      .then(data => setItems(data.summaries || []))
      .catch(() => setFailed(true));
  }, []);

  const open = entryId => onNavigate?.("journal", { entryId });

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-4 py-6">
        <section aria-labelledby="memory-summaries" className="flex flex-col gap-2">
          <h2 id="memory-summaries" className="text-lg font-medium text-foreground">Summaries</h2>
          <p className="text-sm text-muted-foreground">Written by AI from your own entries. Check each line against its quotes.</p>
          {failed && <p role="alert" className="text-sm text-destructive">Couldn’t load your summaries.</p>}
          {!failed && items === null && <p role="status" className="text-sm text-muted-foreground">Loading…</p>}
          {items?.length === 0 && (
            <p className="text-sm text-muted-foreground">No summaries yet. They’re written in the background as you write.</p>
          )}
          <ul className="divide-y divide-border">
            {items?.map(item => (
              <li key={item.id} className="py-4">
                <details>
                  <summary className="flex min-h-11 cursor-pointer flex-wrap items-center gap-2">
                    <span className="text-base text-foreground">{title(item)}</span>
                    <Badge variant="outline">Unreviewed</Badge>
                  </summary>
                  <ul className="flex flex-col gap-4 pt-3">
                    {item.sentences.map(sentence => (
                      <li key={sentence.text} className="flex flex-col gap-1">
                        <p className="text-base text-foreground">{sentence.text}</p>
                        {sentence.evidence.map(ev => (
                          <EvidenceQuote key={ev.entry_id + ev.quote} quote={ev.quote} date={ev.date} onOpen={() => open(ev.entry_id)} />
                        ))}
                      </li>
                    ))}
                  </ul>
                </details>
              </li>
            ))}
          </ul>
        </section>
        <Consolidation onOpen={open} />
      </div>
    </div>
  );
}
