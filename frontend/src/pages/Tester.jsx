import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

const API = import.meta.env.VITE_API_URL ||
  (window.location.hostname === "localhost" ? "http://localhost:8000" : "https://thoughtb-production.up.railway.app");

// The token rides in the #fragment, which is never sent to a server. Take it out of the address bar.
function readToken() {
  const fromHash = window.location.hash.slice(1);
  if (fromHash) {
    sessionStorage.setItem("tb_tester", fromHash);
    window.history.replaceState(null, "", window.location.pathname);
  }
  return fromHash || sessionStorage.getItem("tb_tester") || "";
}
const token = readToken();

async function post(path, body) {
  const res = await fetch(`${API}/fidelity/tester/${path}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, referrerPolicy: "no-referrer",
    body: JSON.stringify({ token, ...body }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(typeof data.detail === "string" ? data.detail : "This link doesn’t work.");
  return data;
}

/** No account, no app shell, no analytics: a question and two answers. */
export default function Tester() {
  const [items, setItems] = useState(null);
  const [agreed, setAgreed] = useState(false);
  const [name, setName] = useState("");
  const [picks, setPicks] = useState({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const robots = Object.assign(document.createElement("meta"), { name: "robots", content: "noindex, nofollow" });
    document.head.appendChild(robots);
    post("view", {}).then(d => setItems(d.items)).catch(e => setMessage(e.message));
    return () => robots.remove();
  }, []);

  const set = (n, patch) => setPicks(p => ({ ...p, [n]: { neither: false, ...p[n], ...patch } }));
  const complete = items?.every(i => picks[i.n]?.pick);

  async function send() {
    setBusy(true);
    try {
      await post("submit", { first_name: name, picks: items.map(i => ({ n: i.n, ...picks[i.n] })) });
      sessionStorage.removeItem("tb_tester");
      setItems(null);
      setMessage("Sent. Thank you.");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-4 bg-background px-4 py-8 text-foreground">
      <h1 className="text-xl font-medium">Which answer is really theirs?</h1>
      {items && !agreed && (
        <>
          <p className="text-muted-foreground">
            Someone you know asked for your judgement. For each question, one answer is theirs and one was written by AI.
            Please keep both to yourself. Only your choices and your first name, if you give it, are saved and shown to them.
          </p>
          <Button type="button" className="min-h-11 self-start" onClick={() => setAgreed(true)}>I understand, start</Button>
        </>
      )}
      {items && agreed && (
        <>
          <Input aria-label="Your first name (optional)" placeholder="Your first name (optional)" maxLength={40}
            className="min-h-11" value={name} onChange={e => setName(e.target.value)} />
          {items.map(item => (
            <Card key={item.n}>
              <fieldset className="flex flex-col gap-3">
                <legend className="mb-2 font-medium">{item.question}</legend>
                {["A", "B"].map(side => (
                  <label key={side} className="flex min-h-11 items-start gap-3 rounded-md border border-border p-3">
                    <input type="radio" name={`q${item.n}`} className="mt-1 size-5 accent-primary"
                      checked={picks[item.n]?.pick === side} onChange={() => set(item.n, { pick: side })} />
                    <span className="min-w-0 whitespace-pre-wrap break-words">
                      <span className="block text-sm text-muted-foreground">Answer {side} is theirs</span>
                      {item[side.toLowerCase()]}
                    </span>
                  </label>
                ))}
                <label className="flex min-h-11 items-center gap-3 text-sm text-muted-foreground">
                  <input type="checkbox" className="size-5 accent-primary" checked={picks[item.n]?.neither || false}
                    onChange={e => set(item.n, { neither: e.target.checked })} />
                  Neither sounds like them
                </label>
              </fieldset>
            </Card>
          ))}
          <Button type="button" className="min-h-11 self-start" disabled={!complete || busy} onClick={send}>Send my choices</Button>
        </>
      )}
      <p role="status" className="text-muted-foreground">{message}</p>
    </main>
  );
}
