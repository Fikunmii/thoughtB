import { useEffect, useState } from "react";
import { authFetch } from "../auth/authService";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";
const TOUCH = "max-md:min-h-11";

/** Messages the user keeps for one person. Nothing sends them and no AI reads them. */
export default function WordsForLater({ personId, name }) {
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [editing, setEditing] = useState(null); // message id
  const [deleting, setDeleting] = useState(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const base = `${API}/people/${personId}/later`;

  useEffect(() => {
    authFetch(base)
      .then(res => res.ok ? res.json() : Promise.reject())
      .then(data => setMessages(data.messages || []))
      .catch(() => setStatus("Couldn’t load your messages. Try again."));
  }, [base, version]);

  async function run(url, method, body, done) {
    setBusy(true);
    try {
      const res = await authFetch(url, {
        method, headers: { "Content-Type": "application/json" },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      if (!res.ok) throw new Error();
      setStatus(done);
      setText("");
      setEditing(null);
      setDeleting(null);
      setVersion(v => v + 1);
    } catch {
      setStatus("That didn’t work. Your words are still here.");
    } finally {
      setBusy(false);
    }
  }

  const button = (label, onClick, variant = "ghost", disabled = false) => (
    <Button type="button" variant={variant} size="sm" className={TOUCH} disabled={busy || disabled} onClick={onClick}>{label}</Button>
  );

  return (
    <Card className="mb-6">
      <CardHeader>
        <CardTitle>Words for later</CardTitle>
        <CardDescription>
          Saved privately for you. They are not sent, and {name} will not receive them, even if something happens to you.
        </CardDescription>
      </CardHeader>
      <Textarea aria-label={`Words for ${name}`} rows={5} maxLength={5000} className="font-editorial text-lg leading-relaxed"
        value={text} onChange={e => setText(e.target.value)} />
      <div className="flex flex-wrap gap-2">
        {button(editing ? "Save changes" : "Save",
          () => run(editing ? `${base}/${editing}` : base, editing ? "PUT" : "POST", { text }, "Saved"), "outline", !text.trim())}
        {editing && button("Cancel", () => { setEditing(null); setText(""); })}
      </div>
      <p role="status" className="text-sm text-muted-foreground">{status}</p>
      <ul className="divide-y divide-border">
        {messages.map(m => (
          <li key={m.id} className="flex flex-col gap-2 py-3">
            <p className="text-xs text-muted-foreground">
              {new Date(m.updated_at).toLocaleDateString(undefined, { dateStyle: "medium" })}
            </p>
            <p className="whitespace-pre-wrap font-editorial text-lg leading-relaxed text-foreground">{m.text}</p>
            <div className="flex flex-wrap items-center gap-2">
              {deleting === m.id ? (
                <>
                  <span className="text-sm text-muted-foreground">Delete for good?</span>
                  {button("Delete", () => run(`${base}/${m.id}`, "DELETE", null, "Deleted"), "destructive")}
                  {button("Keep", () => setDeleting(null))}
                </>
              ) : (
                <>
                  {button("Edit", () => { setEditing(m.id); setText(m.text); setStatus(""); })}
                  {button("Delete", () => setDeleting(m.id))}
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
