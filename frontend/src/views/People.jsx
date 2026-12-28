import { useEffect, useState } from "react";
import { authFetch } from "../auth/authService";
import AskAsMe from "@/components/AskAsMe";
import PersonProfile from "@/components/PersonProfile";
import WordsForLater from "@/components/WordsForLater";
import DateReminders from "@/components/DateReminders";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";

export default function People({ onNavigate, params }) {
  const [people, setPeople] = useState(null);
  const [openId, setOpenId] = useState(params?.personId || null);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);

  useEffect(() => {
    authFetch(`${API}/people`)
      .then(res => res.ok ? res.json() : Promise.reject())
      .then(data => { setPeople(data.people || []); setError(""); })
      .catch(() => setError("Couldn’t load your people. Try again."));
  }, [version]);

  async function add() {
    try {
      const res = await authFetch(`${API}/people`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }),
      });
      if (!res.ok) throw new Error();
      const { id } = await res.json();
      setName("");
      setVersion(v => v + 1);
      setOpenId(id);
    } catch {
      setError("Couldn’t add that person. Try again.");
    }
  }

  const refresh = () => setVersion(v => v + 1);
  const open = people?.find(p => p.id === openId);

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 md:px-6">
      {open ? (
        <>
          <Button type="button" variant="ghost" className="mb-4 max-md:min-h-11" onClick={() => setOpenId(null)}>
            ← People
          </Button>
          <PersonProfile key={open.id} person={open} people={people} onChanged={refresh} onNavigate={onNavigate} />
          <AskAsMe key={`ask-${open.id}`} onNavigate={onNavigate} personId={open.id} personName={open.name} />
          <WordsForLater key={`later-${open.id}`} personId={open.id} name={open.name} />
          <DateReminders key={`dates-${open.id}`} personId={open.id} />
        </>
      ) : (
        <>
          <h1 className="font-editorial text-xl italic leading-snug text-foreground">People</h1>
          <p className="mt-1 text-sm text-muted-foreground">Your side of each relationship. Only you see this.</p>
          <div className="mt-4 flex gap-2">
            <Input aria-label="Add a person" placeholder="Add a person" value={name} maxLength={80}
              className="max-md:h-11" onChange={e => setName(e.target.value)} />
            <Button type="button" variant="outline" className="max-md:min-h-11" disabled={!name.trim()} onClick={add}>
              Add
            </Button>
          </div>
          {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
          {people === null && !error && <p className="mt-4 text-sm text-muted-foreground">Loading…</p>}
          {people?.length === 0 && (
            <p className="mt-4 text-sm text-muted-foreground">
              No one yet. Write about someone in your journal, or add them above.
            </p>
          )}
          <ul className="mt-4 divide-y divide-border">
            {people?.map(p => (
              <li key={p.id}>
                <button type="button" onClick={() => setOpenId(p.id)}
                  className="flex min-h-11 w-full flex-wrap items-center gap-2 py-3 text-left">
                  <span className="text-base text-foreground">{p.name}</span>
                  <span className="text-sm text-muted-foreground">
                    {p.role || (p.confirmed ? "" : "No profile yet")}
                  </span>
                  {p.waiting > 0 && <Badge variant="info">{p.waiting} to review</Badge>}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
