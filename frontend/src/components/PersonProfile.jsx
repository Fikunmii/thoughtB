import { useEffect, useState } from "react";
import { authFetch } from "../auth/authService";
import EvidenceQuote from "@/components/EvidenceQuote";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";
const TOUCH = "max-md:min-h-11";
const SELECT = "h-9 max-md:h-11 rounded-input border border-input bg-background px-2 text-sm text-foreground";
const FIELDS = [
  ["bond", "What they are to you", n => `Who is ${n} to you?`],
  ["owe", "What you owe them", n => `What do you owe ${n}?`],
  ["expect", "What you expect from them", n => `What do you expect from ${n}?`],
  ["around", "Who you are with them", n => `How are you different when you’re with ${n}?`],
  ["tone", "How you talk to them", n => `How do you talk to ${n}?`],
  ["support", "How you support them", n => `When ${n} is upset, what do they need from you?`],
  ["trust", "What you trust them with", n => `What would you trust ${n} with, and what not?`],
  ["limits", "What you won’t say or do", n => `What would you never say or do to ${n}?`],
  ["story", "Your story together", n => `What moment with ${n} do you still think about?`],
  ["friction", "Friction", n => `What do you and ${n} keep clashing over?`],
  ["repair", "How you make up", n => `After a quarrel, how do you and ${n} make up?`],
  ["hope", "What you want it to become", n => `What do you want things with ${n} to be like?`],
  ["cares", "What matters to them", n => `What has ${n} said they hope for or worry about?`],
  ["dates", "Important dates", n => `Which dates matter with ${n}, and why?`],
  ["mixed", "Mixed feelings", n => `What do you feel two ways about with ${n}?`],
  ["unsaid", "Things left unsaid", n => `What have you wanted to tell ${n} and haven’t?`],
  ["shaped", "How they’ve shaped you", n => `What did you learn or pick up from ${n}?`],
];
const DATED = ["story", "friction", "repair"];
/** "2024", "2024-03" or "2024-03-15" in plain words. */
const whenLabel = value => value.length === 4 ? value : new Date(`${value.length === 7 ? `${value}-01` : value}T12:00:00`)
  .toLocaleDateString(undefined, value.length === 7 ? { year: "numeric", month: "long" } : { dateStyle: "medium" });
const WhenInput = ({ value, onChange }) => (
  <label className="flex flex-col gap-1 text-sm text-muted-foreground">When? (optional)
    <Input type="month" placeholder="2024-03" className="max-md:h-11" value={value.slice(0, 7)} onChange={e => onChange(e.target.value)} />
  </label>
);
const EMPTY = {
  review_first: "Review the ones above first.",
  no_writing: "Write about them in your journal first.",
  nothing_new: "Nothing new is well supported yet.",
};

async function send(path, method, body) {
  const res = await authFetch(`${API}/people/${path}`, {
    method, headers: { "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (res.status === 402) return null;
  if (!res.ok) throw new Error();
  return res.json();
}

function Line({ fact, base, run, onNavigate }) {
  const [draft, setDraft] = useState(null);
  const [retiring, setRetiring] = useState(false);
  const [when, setWhen] = useState(fact.happened_on || "");
  const dated = DATED.includes(fact.field);
  const confirmed = fact.status === "confirmed";
  const act = (label, onClick, variant = "ghost") => (
    <Button type="button" variant={variant} size="sm" className={TOUCH} onClick={onClick}>{label}</Button>
  );
  return (
    <li className="flex flex-col gap-2 py-3">
      {!confirmed && <Badge variant="outline">Unconfirmed</Badge>}
      {fact.happened_on && draft === null && <p className="text-xs text-muted-foreground">{whenLabel(fact.happened_on)}</p>}
      {dated && draft !== null && <WhenInput value={when} onChange={setWhen} />}
      {draft === null
        ? <p className={fact.corrected ? "font-editorial text-lg leading-relaxed text-foreground" : "text-base text-foreground"}>{fact.text}</p>
        : <Textarea aria-label="Your wording" className="font-editorial" value={draft} maxLength={300} onChange={e => setDraft(e.target.value)} />}
      {fact.evidence.map(ev => (
        <EvidenceQuote key={ev.entry_id} quote={ev.quote} date={ev.date} onOpen={() => onNavigate?.("journal", { entryId: ev.entry_id })} />
      ))}
      <div className="flex flex-wrap gap-2">
        {draft !== null ? (
          <>
            {act("Save", () => run(() => send(`${base}/${fact.id}`, "PUT", { text: draft, ...(dated ? { happened_on: when } : {}) })).then(ok => ok && setDraft(null)), "outline")}
            {act("Cancel", () => setDraft(null))}
          </>
        ) : retiring ? (
          <>
            <span className="text-sm text-muted-foreground">Move this to your history?</span>
            {act("Yes, no longer true", () => run(() => send(`${base}/${fact.id}`, "PUT", { action: "retire" })), "outline")}
            {act("Keep", () => setRetiring(false))}
          </>
        ) : (
          <>
            {!confirmed && act("Confirm", () => run(() => send(`${base}/${fact.id}`, "PUT", { action: "confirm" })), "outline")}
            {act("Correct", () => setDraft(fact.text))}
            {!confirmed && act("Reject", () => run(() => send(`${base}/${fact.id}`, "PUT", { action: "reject" })))}
            {confirmed && act("No longer true", () => setRetiring(true))}
            {confirmed && act("Delete", () => run(() => send(`${base}/${fact.id}`, "DELETE")))}
          </>
        )}
      </div>
    </li>
  );
}

export default function PersonProfile({ person, people, onChanged, onNavigate }) {
  const [facts, setFacts] = useState(null);
  const [form, setForm] = useState({ role: person.role, closeness: person.closeness, status: person.status });
  const [answer, setAnswer] = useState("");
  const [field, setField] = useState("");
  const [when, setWhen] = useState("");
  const [other, setOther] = useState("");
  const [confirming, setConfirming] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    authFetch(`${API}/people/${person.id}`)
      .then(res => res.ok ? res.json() : Promise.reject())
      .then(data => setFacts(data.facts || []))
      .catch(() => setStatus("Couldn’t load this profile. Try again."));
  }, [person.id, version]);

  /** Run one change, then reload. Returns true if it worked. */
  async function run(change, done = "") {
    setBusy(true);
    try {
      const data = await change();
      if (data === null) return false;
      setStatus(EMPTY[data.reason] || done);
      setVersion(v => v + 1);
      onChanged();
      return true;
    } catch {
      setStatus("That didn’t work. Try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  const base = `${person.id}/facts`;
  // One question at a time: the first thing with nothing recorded, unless another is picked
  const next = FIELDS.find(([key]) => !facts?.some(f => f.field === key));
  const asking = FIELDS.find(([key]) => key === field) || next || FIELDS[0];
  const set = key => e => setForm(f => ({ ...f, [key]: e.target.value }));

  return (
    <Card className="mb-6">
      <CardHeader>
        <CardTitle>{person.name}</CardTitle>
        {person.aliases.length > 0 && <p className="text-sm text-muted-foreground">Also: {person.aliases.join(", ")}</p>}
      </CardHeader>

      <div className="grid gap-2 sm:grid-cols-3">
        <label className="flex flex-col gap-1 text-sm text-muted-foreground">Your role with them
          <Input className="max-md:h-11" placeholder="Friend, brother, boss…" value={form.role} maxLength={80} onChange={set("role")} /></label>
        <label className="flex flex-col gap-1 text-sm text-muted-foreground">Closeness
          <select className={SELECT} value={form.closeness} onChange={set("closeness")}>
            <option value="">Not set</option><option value="close">Close</option><option value="friendly">Friendly</option>
            <option value="formal">Formal</option><option value="strained">Strained</option>
          </select></label>
        <label className="flex flex-col gap-1 text-sm text-muted-foreground">Status
          <select className={SELECT} value={form.status} onChange={set("status")}>
            <option value="current">Current</option><option value="distant">Distant</option>
            <option value="ended">Ended</option><option value="passed">Passed away</option>
          </select></label>
      </div>
      <Button type="button" variant="outline" className={`self-start ${TOUCH}`} disabled={busy}
        onClick={() => run(() => send(person.id, "PUT", form), "Saved")}>Save</Button>

      <div className="flex flex-col gap-2">
        <label className="text-base text-foreground" htmlFor="person-answer">{asking[2](person.name)}</label>
        <Textarea id="person-answer" className="font-editorial" rows={2} maxLength={300} value={answer} onChange={e => setAnswer(e.target.value)} />
        {DATED.includes(asking[0]) && <WhenInput value={when} onChange={setWhen} />}
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" className={TOUCH} disabled={busy || !answer.trim()}
            onClick={() => run(() => send(base, "POST", { field: asking[0], text: answer, happened_on: DATED.includes(asking[0]) ? when : "" }), "Added")
              .then(ok => { if (ok) { setAnswer(""); setField(""); setWhen(""); } })}>Add answer</Button>
          <select aria-label="Choose another question" className={SELECT} value={asking[0]} onChange={e => setField(e.target.value)}>
            {FIELDS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
          <Button type="button" variant="ghost" className={TOUCH} disabled={busy}
            onClick={() => { setStatus("Reading your entries…"); run(() => send(`${person.id}/suggest`, "POST")); }}>
            Suggest from my writing
          </Button>
        </div>
        <p role="status" className="text-sm text-muted-foreground">{status}</p>
      </div>

      {FIELDS.map(([key, label]) => {
        const lines = (facts?.filter(f => f.field === key) || [])
          .sort((a, b) => (b.happened_on || "").localeCompare(a.happened_on || ""));
        return lines.length > 0 && (
          <section key={key}>
            <h2 className="font-sans text-sm font-medium text-muted-foreground">{label}</h2>
            <ul className="divide-y divide-border">
              {lines.map(f => <Line key={f.id} fact={f} base={base} run={run} onNavigate={onNavigate} />)}
            </ul>
          </section>
        );
      })}

      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
        {people.length > 1 && (
          <>
            <select aria-label="Same person under another name" className={SELECT} value={other}
              onChange={e => { setOther(e.target.value); setConfirming(""); }}>
              <option value="">Also known as…</option>
              {people.filter(p => p.id !== person.id).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            {other && confirming !== "merge" && (
              <Button type="button" variant="ghost" className={TOUCH} onClick={() => setConfirming("merge")}>Merge</Button>
            )}
            {confirming === "merge" && (
              <Button type="button" variant="outline" className={TOUCH} disabled={busy}
                onClick={() => run(() => send(`${person.id}/merge`, "POST", { other_id: other }), "Merged")
                  .then(() => { setOther(""); setConfirming(""); })}>
                Yes, merge for good
              </Button>
            )}
          </>
        )}
        {confirming === "delete" ? (
          <Button type="button" variant="destructive" className={TOUCH} disabled={busy}
            onClick={() => run(() => send(`${person.id}/profile`, "DELETE"), "Profile deleted")
              .then(() => { setForm({ role: "", closeness: "", status: "current" }); setConfirming(""); })}>
            Yes, delete profile, saved words and dates
          </Button>
        ) : (
          <Button type="button" variant="ghost" className={TOUCH} onClick={() => setConfirming("delete")}>Delete profile</Button>
        )}
      </div>
    </Card>
  );
}
