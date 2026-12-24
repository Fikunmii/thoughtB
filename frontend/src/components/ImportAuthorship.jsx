import { useEffect, useState } from "react";
import { authFetch } from "../auth/authService";
import { Button } from "@/components/ui/button";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";
const LABELS = { file: "Uploaded files", limitless: "Limitless recordings", forwarded: "Forwarded emails" };

/** Mark everything from one import source at once. */
export default function ImportAuthorship() {
  const [groups, setGroups] = useState([]);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    authFetch(`${API}/authorship/imports`)
      .then(res => res.ok ? res.json() : Promise.reject())
      .then(setGroups)
      .catch(() => setStatus("Couldn\u2019t load your imports."));
  }, [version]);

  async function mark(source, authorship) {
    setBusy(true);
    try {
      const res = await authFetch(`${API}/authorship/imports`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source, authorship }),
      });
      if (!res.ok) throw new Error();
      const { updated } = await res.json();
      setStatus(`${updated} entries updated. Reprocessing in the background.`);
      setVersion(v => v + 1);
    } catch {
      setStatus("Couldn\u2019t update. Try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!groups.length && !status) return null;
  return (
    <div className="mb-8 flex flex-col gap-2 text-sm">
      {groups.length > 0 && <p className="text-muted-foreground">
        Only writing marked as yours shapes your graph and biography.
      </p>}
      {groups.map(({ source, counts }) => {
        const total = Object.values(counts).reduce((a, b) => a + b, 0);
        return (
          <div key={source} className="flex flex-wrap items-center gap-2">
            <span>{LABELS[source]}: {counts.self || 0} of {total} marked as yours</span>
            <Button type="button" variant="outline" size="sm" className="max-md:min-h-11" disabled={busy} onClick={() => mark(source, "self")}>
              I wrote all of these
            </Button>
            <Button type="button" variant="ghost" size="sm" className="max-md:min-h-11" disabled={busy} onClick={() => mark(source, "mixed")}>
              Not all mine
            </Button>
          </div>
        );
      })}
      <span role="status" className="text-muted-foreground">{status}</span>
    </div>
  );
}
