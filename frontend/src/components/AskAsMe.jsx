import { useState } from "react";
import { authFetch } from "../auth/authService";
import EvidenceQuote from "@/components/EvidenceQuote";
import RateDraft from "@/components/RateDraft";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";
const REASONS = {
  confirm_first: "Confirm at least one statement about yourself first.",
  boundary: "I held that draft back because it would cross a limit you set. Review your limits under People.",
  not_enough: "I don’t know what you’d say to this yet. Write about it, then ask again.",
};

/** A draft of what the user might say. It is shown, never saved or sent. */
export default function AskAsMe({ onNavigate, personId, personName }) {
  const [question, setQuestion] = useState("");
  const [result, setResult] = useState(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  async function ask() {
    setBusy(true);
    setResult(null);
    setStatus("Thinking it through…");
    try {
      const res = await authFetch(`${API}/identity/ask`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, person_id: personId }),
      });
      if (res.status === 402) return setStatus("");
      if (!res.ok) throw new Error();
      const data = await res.json();
      setResult(data.answer ? { ...data, question: question.trim() } : null);
      setStatus(data.answer ? "" : REASONS[data.reason] || REASONS.not_enough);
    } catch {
      setStatus("Couldn’t draft an answer. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="mb-8">
      <CardHeader>
        <CardTitle>{personName ? `What would I say to ${personName}?` : "What would I say?"}</CardTitle>
        <CardDescription>A draft in your voice, from what you’ve confirmed and written. Only you see it.</CardDescription>
      </CardHeader>
      <Textarea aria-label="Your question" rows={2} maxLength={600} value={question}
        placeholder={personName ? `${personName} has had a hard week.` : "My brother asks whether he should take the job. What would I tell him?"}
        onChange={e => setQuestion(e.target.value)} />
      <Button type="button" variant="outline" className="self-start max-md:min-h-11"
        disabled={busy || !question.trim()} onClick={ask}>
        {busy ? "Drafting…" : "Draft my answer"}
      </Button>
      <p role="status" className="text-sm text-muted-foreground">{status}</p>
      {result && (
        <div className="flex flex-col gap-3">
          <Badge variant="outline">AI draft, not your words</Badge>
          <p className="whitespace-pre-wrap font-editorial text-lg leading-relaxed text-foreground">{result.answer}</p>
          <p className="text-sm text-muted-foreground">Based on:</p>
          <ul className="list-disc pl-5 text-sm text-muted-foreground">
            {result.statements.map(text => <li key={text}>{text}</li>)}
          </ul>
          {result.entries.map(entry => (
            <EvidenceQuote key={entry.id} date={entry.date} onOpen={() => onNavigate?.("journal", { entryId: entry.id })}
              quote={`${entry.excerpt.slice(0, 160)}${entry.excerpt.length > 160 ? "…" : ""}`} />
          ))}
          <RateDraft key={result.run_id} runId={result.run_id} question={result.question} draft={result.answer} />
        </div>
      )}
    </Card>
  );
}
