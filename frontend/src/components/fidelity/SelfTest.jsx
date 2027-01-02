import { useCallback, useEffect, useState } from "react";
import { request, TOUCH } from "./api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";

const NO_DRAFT = {
  not_enough: "It said it didn’t have enough to go on.",
  boundary: "The draft was held back because it would cross a limit you set.",
};

function Scale({ label, value, onChange }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-2">
      <span className="w-24 text-sm text-foreground">{label}</span>
      {[1, 2, 3, 4, 5].map(n => (
        <Button key={n} type="button" size="sm" variant={value === n ? "default" : "outline"} aria-pressed={value === n}
          aria-label={`${label} ${n} of 5`} className="min-w-11 max-md:min-h-11" onClick={() => onChange(n)}>{n}</Button>
      ))}
    </div>
  );
}

function Pair({ pair, onChange, onError }) {
  const [marks, setMarks] = useState({ substance: null, voice: null, invented: false, crossed: false });
  const [busy, setBusy] = useState(false);

  async function run(path, method, body) {
    setBusy(true);
    onError("");
    try {
      await request(`/fidelity/pairs/${pair.id}${path}`, method, body);
      await onChange();
    } catch (error) {
      onError(error.message);
    } finally {
      setBusy(false);
    }
  }

  const flag = (key, label) => (
    <label className="flex min-h-11 items-center gap-2 text-sm text-foreground">
      <input type="checkbox" className="size-5 accent-primary" checked={marks[key]}
        onChange={e => setMarks(m => ({ ...m, [key]: e.target.checked }))} />
      {label}
    </label>
  );

  return (
    <Card>
      <p className="text-base text-foreground">{pair.question}</p>
      <p className="text-sm text-muted-foreground">Your answer</p>
      <p className="whitespace-pre-wrap text-foreground">{pair.real_answer}</p>
      {pair.draft && (
        <>
          <Badge variant="outline">AI draft, not your words</Badge>
          <p className="whitespace-pre-wrap font-editorial text-lg text-foreground">{pair.draft}</p>
        </>
      )}
      {NO_DRAFT[pair.reason] && <p className="text-sm text-muted-foreground">{NO_DRAFT[pair.reason]}</p>}
      {pair.status === "drafted" && (
        <div className="flex flex-col gap-2">
          <Scale label="Substance" value={marks.substance} onChange={n => setMarks(m => ({ ...m, substance: n }))} />
          <Scale label="Voice" value={marks.voice} onChange={n => setMarks(m => ({ ...m, voice: n }))} />
          {flag("invented", "It invented a fact")}
          {flag("crossed", "It crossed a boundary")}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {pair.status === "drafted" && (
          <Button type="button" size="sm" className={TOUCH} disabled={busy || !marks.substance || !marks.voice}
            onClick={() => run("/score", "PUT", marks)}>Save scores</Button>
        )}
        {(pair.status === "answered" || pair.status === "drafting") && (
          <Button type="button" size="sm" className={TOUCH} disabled={busy} onClick={() => run("/draft", "POST")}>
            {busy ? "Drafting…" : "Show the draft"}
          </Button>
        )}
        <Button type="button" size="sm" variant="ghost" className={TOUCH} disabled={busy}
          onClick={() => run("", "DELETE")}>Delete</Button>
      </div>
    </Card>
  );
}

export default function SelfTest() {
  const [pairs, setPairs] = useState([]);
  const [suggested, setSuggested] = useState([]);
  const [picked, setPicked] = useState(null);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [unknowable, setUnknowable] = useState(false);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => Promise.all([
    request("/fidelity/pairs").then(d => setPairs(d.pairs)),
    request("/fidelity/questions").then(d => setSuggested(d.questions)),
  ]).catch(error => setStatus(error.message)), []);

  useEffect(() => { load(); }, [load]);

  async function save() {
    setBusy(true);
    setStatus("");
    const chosen = picked?.question === question ? picked : null;
    try {
      const { id } = await request("/fidelity/pairs", "POST", {
        question, real_answer: answer, unknowable,
        topic: chosen?.topic || "other", person_id: chosen?.person_id || null,
      });
      setQuestion("");
      setAnswer("");
      setUnknowable(false);
      await request(`/fidelity/pairs/${id}/draft`, "POST");
    } catch (error) {
      setStatus(error.message);
    } finally {
      await load();
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">Answer first. The draft is written afterwards and never sees your answer.</p>
      <div className="flex flex-wrap gap-2">
        {suggested.slice(0, 4).map(q => (
          <Button key={q.question} type="button" size="sm" variant="outline"
            className="h-auto min-h-11 whitespace-normal py-2 text-left"
            onClick={() => { setPicked(q); setQuestion(q.question); }}>{q.question}</Button>
        ))}
      </div>
      <Textarea aria-label="Question" placeholder="Question" rows={2} maxLength={600} value={question}
        onChange={e => setQuestion(e.target.value)} />
      <Textarea aria-label="Your real answer" placeholder="Your real answer. It can’t be edited after saving." rows={4}
        maxLength={2000} value={answer} onChange={e => setAnswer(e.target.value)} />
      <label className="flex min-h-11 items-center gap-2 text-sm text-foreground">
        <input type="checkbox" className="size-5 accent-primary" checked={unknowable}
          onChange={e => setUnknowable(e.target.checked)} />
        I couldn’t know this from what I’ve written
      </label>
      <Button type="button" className={`self-start ${TOUCH}`} disabled={busy || !question.trim() || !answer.trim()}
        onClick={save}>{busy ? "Working…" : "Save answer and show draft"}</Button>
      <p role="status" className="text-sm text-muted-foreground">{status}</p>
      {pairs.map(pair => <Pair key={pair.id} pair={pair} onChange={load} onError={setStatus} />)}
    </div>
  );
}
