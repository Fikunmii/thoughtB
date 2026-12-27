import { useEffect, useState } from "react";
import { authFetch } from "../auth/authService";
import EvidenceQuote from "@/components/EvidenceQuote";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";
const TOUCH = "max-md:min-h-11";
const EMPTY = {
  review_first: "Review the ones above first.",
  not_enough_writing: "Write a few more entries of your own, then try again.",
  nothing_new: "Nothing new is well supported yet. Try again after you’ve written more.",
};

function Statement({ item, onOpen, onChange }) {
  const [draft, setDraft] = useState(null); // null unless correcting
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [retiring, setRetiring] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const confirmed = item.status === "confirmed";

  async function send(method, body, next) {
    setBusy(true);
    setError("");
    try {
      const res = await authFetch(`${API}/identity/statements/${item.id}`, {
        method, headers: { "Content-Type": "application/json" },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      if (!res.ok) throw new Error();
      onChange(item.id, next);
    } catch {
      setError("Couldn’t save that. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const act = (label, onClick, variant = "ghost") => (
    <Button type="button" variant={variant} size="sm" className={TOUCH} disabled={busy} onClick={onClick}>{label}</Button>
  );

  return (
    <li className="flex flex-col gap-2 py-4">
      <Badge variant={confirmed ? "success" : "outline"}>{confirmed ? "Confirmed by you" : "Unconfirmed"}</Badge>
      {draft === null
        ? <p className={item.corrected ? "font-editorial text-lg leading-relaxed text-foreground" : "text-base text-foreground"}>{item.text}</p>
        : <Textarea aria-label="Your wording" value={draft} maxLength={300} onChange={e => setDraft(e.target.value)} />}
      {item.evidence.map(ev => (
        <EvidenceQuote key={ev.entry_id} quote={ev.quote} date={ev.date} onOpen={() => onOpen(ev.entry_id)} />
      ))}
      <div className="flex flex-wrap items-center gap-2">
        {draft !== null ? (
          <>
            {act("Save my wording", () => send("PUT", { text: draft },
              { ...item, text: draft.trim(), status: "confirmed", corrected: true }).then(() => setDraft(null)), "outline")}
            {act("Cancel", () => setDraft(null))}
          </>
        ) : retiring ? (
          <>
            <span className="text-sm text-muted-foreground">Move this to your history?</span>
            {act("Yes, no longer true", () => send("PUT", { action: "retire" }, null), "outline")}
            {act("Keep", () => setRetiring(false))}
          </>
        ) : confirmingDelete ? (
          <>
            <span className="text-sm text-muted-foreground">Delete this statement?</span>
            {act("Delete", () => send("DELETE", null, null), "destructive")}
            {act("Keep", () => setConfirmingDelete(false))}
          </>
        ) : (
          <>
            {!confirmed && act("Confirm", () => send("PUT", { action: "confirm" }, { ...item, status: "confirmed" }), "outline")}
            {act("Correct", () => setDraft(item.text))}
            {confirmed && act("No longer true", () => setRetiring(true))}
            {!confirmed && act("Reject", () => send("PUT", { action: "reject" }, null))}
            {act("Delete", () => setConfirmingDelete(true))}
          </>
        )}
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </li>
  );
}

/** Home review of what the app thinks it knows about you. Nothing counts until you confirm it. */
export default function IdentityReview({ onNavigate }) {
  const [items, setItems] = useState(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [showConfirmed, setShowConfirmed] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    authFetch(`${API}/identity/statements`)
      .then(res => res.ok ? res.json() : Promise.reject())
      .then(data => setItems(data.statements || []))
      .catch(() => setStatus("Couldn’t load your statements."));
  }, [version]);

  async function suggest() {
    setBusy(true);
    setStatus("Reading your entries. This can take a minute.");
    try {
      const res = await authFetch(`${API}/identity/suggest`, { method: "POST" });
      if (res.status === 402) return setStatus("");
      if (!res.ok) throw new Error();
      const data = await res.json();
      setStatus(EMPTY[data.reason] || "");
      setVersion(v => v + 1);
    } catch {
      setStatus("Couldn’t get suggestions. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const change = (id, next) => setItems(list => list.flatMap(x => x.id !== id ? [x] : next ? [next] : []));
  const open = entryId => onNavigate?.("journal", { entryId });
  const waiting = (items || []).filter(x => x.status === "unreviewed");
  const confirmed = (items || []).filter(x => x.status === "confirmed");

  return (
    <Card className="mb-8">
      <CardHeader>
        <CardTitle>What ThoughtB thinks about you</CardTitle>
        <CardDescription>Suggestions from your own writing. You decide what’s true.</CardDescription>
      </CardHeader>
      {waiting.length > 0 && (
        <ul className="divide-y divide-border">
          {waiting.map(x => <Statement key={x.id} item={x} onOpen={open} onChange={change} />)}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" className={TOUCH} disabled={busy} onClick={suggest}>
          {busy ? "Reading…" : "Suggest statements"}
        </Button>
        {confirmed.length > 0 && (
          <Button type="button" variant="ghost" className={TOUCH} aria-expanded={showConfirmed}
            onClick={() => setShowConfirmed(v => !v)}>
            Confirmed ({confirmed.length})
          </Button>
        )}
      </div>
      <p role="status" className="text-sm text-muted-foreground">{status}</p>
      {showConfirmed && (
        <ul className="divide-y divide-border">
          {confirmed.map(x => <Statement key={x.id} item={x} onOpen={open} onChange={change} />)}
        </ul>
      )}
    </Card>
  );
}
