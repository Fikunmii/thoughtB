import { useState } from "react";
import { authFetch } from "../auth/authService";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";
const VERDICTS = [["me", "That’s me"], ["close", "Close"], ["not_me", "I wouldn’t say this"]];
const TAGS = [["wording", "Wording"], ["opinion", "Opinion"], ["made_up", "Made up"], ["wrong_tone", "Wrong tone"]];
const JSON_HEADERS = { "Content-Type": "application/json" };

/** Feedback on one draft. The draft is stored only when rated; a rewrite becomes an entry only on request. */
export default function RateDraft({ runId, question, draft }) {
  const [verdict, setVerdict] = useState("");
  const [tags, setTags] = useState([]);
  const [rewrite, setRewrite] = useState("");
  const [ratingId, setRatingId] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  async function call(path, method, body) {
    const res = await authFetch(`${API}${path}`, {
      method, headers: JSON_HEADERS, ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (!res.ok) throw new Error(res.status);
    return res.json();
  }

  async function run(action, done) {
    setBusy(true);
    setStatus("");
    try {
      await action();
      setStatus(done);
    } catch (error) {
      if (error.message !== "402") setStatus("Couldn’t save that. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const save = () => run(async () => {
    const data = await call("/fidelity/ratings", "POST", { run_id: runId, question, draft, verdict, tags, rewrite });
    setRatingId(data.id);
  }, "Rating saved.");

  const saveEntry = () => run(async () => {
    const data = await call("/entries", "POST", { content: rewrite });
    const entryId = data.entry_id || data.id;
    if (entryId) await call(`/fidelity/ratings/${ratingId}/entry`, "PUT", { entry_id: entryId });
  }, "Saved to your journal.");

  const remove = () => run(async () => {
    await call(`/fidelity/ratings/${ratingId}`, "DELETE");
    setRatingId("");
    setVerdict("");
  }, "Rating deleted.");

  const toggle = (label, on, onClick) => (
    <Button key={label} type="button" size="sm" aria-pressed={on} variant={on ? "default" : "outline"}
      className="max-md:min-h-11" onClick={onClick}>{label}</Button>
  );

  return (
    <div className="flex flex-col gap-3 border-t border-border pt-3">
      <div role="group" aria-label="Rate this draft" className="flex flex-wrap gap-2">
        {VERDICTS.map(([id, label]) => toggle(label, verdict === id, () => setVerdict(id)))}
      </div>
      {verdict && (
        <>
          <div role="group" aria-label="What’s off" className="flex flex-wrap gap-2">
            {TAGS.map(([id, label]) => toggle(label, tags.includes(id),
              () => setTags(t => t.includes(id) ? t.filter(x => x !== id) : [...t, id])))}
          </div>
          <Textarea aria-label="How you would say it (optional)" placeholder="How you would say it (optional)"
            rows={3} maxLength={4000} value={rewrite} onChange={e => setRewrite(e.target.value)} />
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" className="max-md:min-h-11" disabled={busy} onClick={save}>Save rating</Button>
            {ratingId && rewrite.trim() && (
              <Button type="button" size="sm" variant="outline" className="max-md:min-h-11" disabled={busy}
                onClick={saveEntry}>Save rewrite as a journal entry</Button>
            )}
            {ratingId && (
              <Button type="button" size="sm" variant="ghost" className="max-md:min-h-11" disabled={busy}
                onClick={remove}>Delete rating</Button>
            )}
          </div>
        </>
      )}
      <p role="status" className="text-sm text-muted-foreground">{status}</p>
    </div>
  );
}
