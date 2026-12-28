import { useEffect, useState } from "react";
import { authFetch } from "../auth/authService";
import { Button } from "@/components/ui/button";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";

/** The people named in an entry or an idea. Tapping one opens their profile. */
export default function PeopleLinks({ entryId, concept, onNavigate }) {
  const [people, setPeople] = useState([]);
  const query = entryId ? `entry=${encodeURIComponent(entryId)}` : `concept=${encodeURIComponent(concept)}`;

  useEffect(() => {
    let live = true;
    authFetch(`${API}/people-mentioned?${query}`)
      .then(res => res.ok ? res.json() : Promise.reject())
      .then(data => live && setPeople(data.people || []))
      .catch(() => live && setPeople([]));   // extra links only: the screen works without them
    return () => { live = false; };
  }, [query]);

  if (!people.length) return null;
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2">
      <span className="text-xs text-muted-foreground">People</span>
      {people.map(p => (
        <Button key={p.id} type="button" variant="outline" size="sm" className="max-md:min-h-11"
          onClick={() => onNavigate?.("people", { personId: p.id })}>
          {p.name}
        </Button>
      ))}
    </div>
  );
}
