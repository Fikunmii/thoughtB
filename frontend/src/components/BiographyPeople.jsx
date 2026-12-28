import { useEffect, useState } from "react";
import { authFetch } from "../auth/authService";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";

/** Choose who the biography may write about. No one is included unless ticked. */
export default function BiographyPeople({ chosen, onChange }) {
  const [people, setPeople] = useState([]);

  useEffect(() => {
    authFetch(`${API}/people`)
      .then(res => res.ok ? res.json() : Promise.reject())
      .then(data => setPeople((data.people || []).filter(p => p.confirmed > 0)))
      .catch(() => setPeople([]));   // the biography can still be written without them
  }, []);

  if (!people.length) return null;
  const toggle = id => onChange(chosen.includes(id) ? chosen.filter(x => x !== id) : [...chosen, id]);
  return (
    <fieldset className="my-3 flex flex-col text-sm text-muted-foreground">
      <legend className="mb-1">Include these people</legend>
      {people.map(p => (
        <label key={p.id} className="flex min-h-11 items-center gap-2 text-foreground">
          <input type="checkbox" checked={chosen.includes(p.id)} onChange={() => toggle(p.id)} />
          {p.name}
        </label>
      ))}
    </fieldset>
  );
}
