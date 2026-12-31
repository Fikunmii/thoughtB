import { useEffect, useState } from "react";
import { authFetch } from "../auth/authService";
import { Button } from "@/components/ui/button";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";

/** What the user had confirmed about one person by the chosen date. */
export default function PersonOnDate({ person, date, onClose, onNavigate }) {
  const [result, setResult] = useState(null);
  const key = `${person.id}|${date}`;

  useEffect(() => {
    let live = true;
    authFetch(`${API}/people/${encodeURIComponent(person.id)}/as-of?date=${date}`)
      .then(res => res.ok ? res.json() : Promise.reject())
      .then(data => live && setResult({ key, lines: data.lines }))
      .catch(() => live && setResult({ key, failed: true }));
    return () => { live = false; };
  }, [person.id, date, key]);

  const current = result?.key === key ? result : null;
  return (
    <div className="absolute bottom-3 left-3 right-3 z-10 flex max-h-[60%] flex-col gap-2 overflow-y-auto rounded-lg border border-border bg-card p-4 md:left-auto md:w-80">
      <div className="flex items-center justify-between gap-2">
        <p className="text-base text-foreground">{person.name}</p>
        <Button type="button" variant="ghost" size="sm" className="max-md:min-h-11" onClick={onClose}>Close</Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Confirmed by {new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { dateStyle: "medium" })}
      </p>
      {!current && <p className="text-sm text-muted-foreground">Loading…</p>}
      {current?.failed && <p role="alert" className="text-sm text-destructive">Couldn’t load this. Try again.</p>}
      {current?.lines?.length === 0 && <p className="text-sm text-muted-foreground">Nothing confirmed about them by then.</p>}
      {current?.lines?.map((line, i) => <p key={i} className="text-sm text-foreground">{line}</p>)}
      <Button type="button" variant="outline" size="sm" className="self-start max-md:min-h-11"
        onClick={() => onNavigate?.("people", { personId: person.id })}>Open profile</Button>
    </div>
  );
}
