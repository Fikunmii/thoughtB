import { useEffect, useState } from "react";
import { authFetch } from "../auth/authService";
import { Button } from "@/components/ui/button";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";
const getJson = url => authFetch(url).then(res => res.ok ? res.json() : Promise.reject());
/** True when the whole name appears in the text. */
const hasName = (text, name) => new RegExp(`(^|[^\\p{L}\\p{N}])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^\\p{L}\\p{N}])`, "iu").test(text);

/**
 * A short card for people named in `text`: what you confirmed about them and a way
 * to their profile. `fields` picks which lines to show.
 */
export default function PersonMatch({ text, fields = ["bond", "shaped"], onNavigate }) {
  const [matches, setMatches] = useState([]);
  const wanted = fields.join(",");

  useEffect(() => {
    let live = true;
    const timer = setTimeout(async () => {
      try {
        const query = (text || "").trim();
        if (query.length < 2) return live && setMatches([]);
        const { people } = await getJson(`${API}/people`);
        const found = people.filter(p => [p.name, ...p.aliases].some(n => hasName(query, n))).slice(0, 3);
        const full = await Promise.all(found.map(async p => {
          const { facts } = await getJson(`${API}/people/${p.id}`);
          return { ...p, lines: facts.filter(f => f.status === "confirmed" && wanted.split(",").includes(f.field)) };
        }));
        if (live) setMatches(full);
      } catch {
        if (live) setMatches([]);   // an extra card only: the screen works without it
      }
    }, 300);
    return () => { live = false; clearTimeout(timer); };
  }, [text, wanted]);

  return matches.map(p => (
    <div key={p.id} className="mb-3 flex flex-col gap-2 rounded-lg border border-border bg-card p-4">
      <p className="text-base text-foreground">{p.name}{p.role && <span className="text-sm text-muted-foreground"> · {p.role}</span>}</p>
      {p.lines.map(f => <p key={f.id} className="font-editorial text-lg leading-relaxed text-foreground">{f.text}</p>)}
      <Button type="button" variant="outline" size="sm" className="self-start max-md:min-h-11"
        onClick={() => onNavigate?.("people", { personId: p.id })}>Open profile</Button>
    </div>
  ));
}
