import { useEffect, useState } from "react";
import { request, TOUCH } from "./api";
import EvidenceQuote from "@/components/EvidenceQuote";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

const LABEL = { computed: "Counted", unreviewed: "Unconfirmed · not used yet", corrected: "Yours" };

function Item({ item, busy, onChange }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(item.text);
  const act = (label, onClick, variant = "outline") => (
    <Button type="button" size="sm" variant={variant} className={TOUCH} disabled={busy} onClick={onClick}>{label}</Button>
  );
  return (
    <li className="flex flex-col gap-2 py-4">
      <Badge variant="outline">{LABEL[item.status]}</Badge>
      {editing
        ? <Textarea aria-label="Your correction" rows={2} maxLength={400} value={text} onChange={e => setText(e.target.value)} />
        : <p className="text-foreground">{item.text}</p>}
      {item.evidence.map(ev => <EvidenceQuote key={ev.entry_id + ev.quote} quote={ev.quote} />)}
      <div className="flex flex-wrap gap-2">
        {editing
          ? act("Save", async () => { await onChange(item.key, "correct", text); setEditing(false); })
          : act("Correct", () => { setText(item.text); setEditing(true); })}
        {item.status === "unreviewed" && act("That’s right", () => onChange(item.key, "confirm"))}
        {act("Delete", () => onChange(item.key, "delete"), "ghost")}
      </div>
    </li>
  );
}

export default function Style() {
  const [profile, setProfile] = useState(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { request("/fidelity/style").then(setProfile).catch(e => setStatus(e.message)); }, []);

  async function run(action) {
    setBusy(true);
    setStatus("");
    try {
      await action();
    } catch (error) {
      setStatus(error.message);
    } finally {
      setBusy(false);
    }
  }

  const build = () => run(async () => {
    const data = await request("/fidelity/style/build", "POST");
    if (data.built) setProfile(data);
    else setStatus(`Write ${data.needed} entries first. You have ${data.entry_count}.`);
  });
  const change = (key, action, text = "") => run(async () =>
    setProfile(await request("/fidelity/style/items", "PUT", { key, action, text })));

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">How you word things. Drafts use it for wording only.</p>
      {profile?.stale && <p className="text-sm text-muted-foreground">Your entries changed. Rebuild to use a profile again.</p>}
      <Button type="button" className={`self-start ${TOUCH}`} disabled={busy} onClick={build}>
        {busy ? "Working…" : profile?.built ? "Rebuild profile" : "Build profile"}
      </Button>
      <p role="status" className="text-sm text-muted-foreground">{status}</p>
      <ul className="divide-y divide-border">
        {profile?.items.map(item => <Item key={item.key} item={item} busy={busy} onChange={change} />)}
      </ul>
    </div>
  );
}
