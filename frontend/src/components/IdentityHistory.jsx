import { useEffect, useState } from "react";
import { authFetch } from "../auth/authService";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";
const KINDS = {
  confirmed: ["success", "Confirmed"],
  reworded: ["info", "Reworded"],
  retired: ["outline", "No longer true"],
};
const longDate = day => new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { dateStyle: "long" });

function Day({ day }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="flex flex-col gap-3 py-5">
      <h3 className="font-sans text-sm font-medium text-muted-foreground">{longDate(day.date)}</h3>
      {day.changes.map((change, i) => {
        const [variant, label] = KINDS[change.kind] || KINDS.confirmed;
        return (
          <div key={`${change.id}-${i}`} className="flex flex-col gap-1">
            <Badge variant={variant}>{label}</Badge>
            <p className="text-base text-foreground">{change.text}</p>
            {change.kind === "reworded" && change.before && (
              <p className="text-sm text-muted-foreground">Before: {change.before}</p>
            )}
          </div>
        );
      })}
      <Button type="button" variant="ghost" size="sm" className="self-start max-md:min-h-11"
        aria-expanded={open} onClick={() => setOpen(v => !v)}>
        Everything true then ({day.held.length})
      </Button>
      {open && (
        <ul className="list-disc pl-5 text-sm text-foreground">
          {day.held.map((text, i) => <li key={i}>{text}</li>)}
        </ul>
      )}
    </li>
  );
}

/** Dated snapshots of the statements the user has confirmed. */
export default function IdentityHistory() {
  const [days, setDays] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    authFetch(`${API}/identity/history`)
      .then(res => res.ok ? res.json() : Promise.reject())
      .then(data => setDays(data.days || []))
      .catch(() => setFailed(true));
  }, []);

  return (
    <div className="mx-auto w-full max-w-[70ch] px-5 py-7 font-sans md:px-12">
      <h2 className="font-editorial text-2xl italic text-foreground">You, over time</h2>
      {failed && <p role="alert" className="mt-3 text-sm text-destructive">Couldn’t load your history. Try again later.</p>}
      {!failed && days === null && <p className="mt-3 text-sm text-muted-foreground">Loading…</p>}
      {days?.length === 0 && (
        <p className="mt-3 text-sm text-muted-foreground">
          Nothing yet. Confirm a statement about yourself on Home and it will appear here.
        </p>
      )}
      <ul className="divide-y divide-border">
        {days?.map(day => <Day key={day.date} day={day} />)}
      </ul>
    </div>
  );
}
