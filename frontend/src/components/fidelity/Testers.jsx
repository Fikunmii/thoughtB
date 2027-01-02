import { useCallback, useEffect, useState } from "react";
import { request, TOUCH } from "./api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const STATE = { open: "Open", expired: "Expired", revoked: "Withdrawn" };

export default function Testers() {
  const [pairs, setPairs] = useState([]);
  const [invites, setInvites] = useState([]);
  const [chosen, setChosen] = useState([]);
  const [link, setLink] = useState("");
  const [status, setStatus] = useState("");

  const load = useCallback(() => Promise.all([
    request("/fidelity/pairs").then(d => setPairs(d.pairs.filter(p => p.status === "scored" && p.draft))),
    request("/fidelity/invites").then(d => setInvites(d.invites)),
  ]).catch(e => setStatus(e.message)), []);

  useEffect(() => { load(); }, [load]);

  async function run(action) {
    setStatus("");
    try {
      await action();
      await load();
    } catch (error) {
      setStatus(error.message);
    }
  }

  const approve = (pair, approved) => run(async () => {
    await request(`/fidelity/pairs/${pair.id}/share`, "PUT", { approved });
    if (!approved) setChosen(c => c.filter(id => id !== pair.id));
    else setChosen(c => [...c, pair.id]);
  });

  const create = () => run(async () => {
    const made = await request("/fidelity/invites", "POST", { pair_ids: chosen });
    setLink(`${window.location.origin}/tester#${made.token}`);
    setChosen([]);
  });

  const ready = pairs.filter(p => p.approved && chosen.includes(p.id));

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        A tester reads both answers, yours and the draft, without being told which is which. Approve each one you’re happy for them to read.
      </p>
      {pairs.length === 0 && <p className="text-sm text-muted-foreground">Score a self-test question first.</p>}
      <ul className="divide-y divide-border">
        {pairs.map(pair => (
          <li key={pair.id} className="flex flex-col gap-2 py-4">
            <p className="text-foreground">{pair.question}</p>
            <p className="whitespace-pre-wrap text-sm text-muted-foreground">Yours: {pair.real_answer}</p>
            <p className="whitespace-pre-wrap text-sm text-muted-foreground">Draft: {pair.draft}</p>
            <label className="flex min-h-11 items-center gap-2 text-sm text-foreground">
              <input type="checkbox" className="size-5 accent-primary" checked={Boolean(pair.approved) && chosen.includes(pair.id)}
                onChange={e => approve(pair, e.target.checked)} />
              A tester may read both answers
            </label>
          </li>
        ))}
      </ul>
      <Button type="button" className={`self-start ${TOUCH}`} disabled={!ready.length} onClick={create}>
        Create link for {ready.length} question{ready.length === 1 ? "" : "s"}
      </Button>
      {link && (
        <div className="flex flex-col gap-2">
          <Input aria-label="Invite link" readOnly value={link} className={TOUCH} onFocus={e => e.target.select()} />
          <p className="text-sm text-muted-foreground">Copy it now. It isn’t shown again and it expires in 14 days.</p>
        </div>
      )}
      <p role="status" className="text-sm text-muted-foreground">{status}</p>
      <ul className="divide-y divide-border">
        {invites.map(i => (
          <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
            <span className="text-sm text-foreground">{i.name || "Link"} · {i.picks} of {i.total} answered · {STATE[i.state]}</span>
            {i.state === "open" && (
              <Button type="button" size="sm" variant="ghost" className={TOUCH}
                onClick={() => run(() => request(`/fidelity/invites/${i.id}`, "DELETE"))}>Withdraw</Button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
