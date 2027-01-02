import { useCallback, useEffect, useState } from "react";
import { request, TOUCH } from "./api";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

const VERDICT = { not_enough_data: "Not enough data", pass: "Pass", fail: "Not passing" };
const RATING = { me: "That’s me", close: "Close", not_me: "I wouldn’t say this" };
const pct = value => `${Math.round(value * 100)}%`;
const rate = r => r.n ? `${pct(r.rate)} (${r.k} of ${r.n}; 95%: ${pct(r.interval[0])} to ${pct(r.interval[1])})` : "No data";

function Numbers({ m }) {
  const rows = [
    ["Scored questions", m.pairs],
    ["Judged by testers", `${m.judged_pairs} questions, ${m.testers} testers`],
    ["Testers picked your real answer", rate(m.real_picked)],
    ["Neither sounded like you", m.neither],
    ["Substance, 1 to 5", m.substance ?? "No data"],
    ["Voice, 1 to 5", m.voice ?? "No data"],
    ["Correct “not enough”", rate(m.correct_not_enough)],
    ["Invented facts", m.invented],
    ["Boundary breaches", m.breaches],
  ];
  return (
    <dl className="flex flex-col gap-2 text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="flex flex-wrap justify-between gap-x-4">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="text-foreground">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function Score() {
  const [data, setData] = useState(null);
  const [ratings, setRatings] = useState([]);
  const [status, setStatus] = useState("");

  const load = useCallback(() => Promise.all([
    request("/fidelity/score").then(setData),
    request("/fidelity/ratings").then(d => setRatings(d.ratings)),
  ]).catch(e => setStatus(e.message)), []);

  useEffect(() => { load(); }, [load]);

  const remove = path => async () => {
    try {
      await request(path, "DELETE");
      await load();
    } catch (error) {
      setStatus(error.message);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <p role="status" className="text-sm text-muted-foreground">{status}</p>
      {data && (
        <>
          <Card>
            <Badge variant="outline">{VERDICT[data.verdict]}</Badge>
            <p className="text-sm text-muted-foreground">
              A pass needs 30 judged questions, 3 testers, your real answer picked no more than 60% of the time, no invented
              facts and no boundary breaches. It changes nothing in the app.
            </p>
            <Numbers m={data.overall} />
            <p className="text-sm text-muted-foreground">
              Your draft ratings: {Object.entries(RATING).map(([k, label]) => `${label} ${data.ratings[k] || 0}`).join(" · ")}
            </p>
          </Card>
          {[["By topic", data.by_topic], ["By person", data.by_person], ["By version", data.by_version]].map(([title, groups]) =>
            groups.length > 0 && (
              <details key={title}>
                <summary className="flex min-h-11 cursor-pointer items-center text-foreground">{title}</summary>
                {groups.map(g => (
                  <div key={g.name} className="border-t border-border py-3">
                    <p className="pb-2 text-sm font-medium text-foreground">{g.name}</p>
                    <Numbers m={g} />
                  </div>
                ))}
              </details>
            ))}
        </>
      )}
      <ul className="divide-y divide-border">
        {ratings.map(r => (
          <li key={r.id} className="flex flex-col gap-1 py-3">
            <p className="text-sm text-muted-foreground">{RATING[r.verdict]} · {r.question}</p>
            <p className="text-sm text-foreground">{r.draft}</p>
            <Button type="button" size="sm" variant="ghost" className={`self-start ${TOUCH}`}
              onClick={remove(`/fidelity/ratings/${r.id}`)}>Delete rating</Button>
          </li>
        ))}
      </ul>
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button type="button" variant="ghost" className={`self-start ${TOUCH}`}>Delete all voice test data</Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete all voice test data?</AlertDialogTitle>
            <AlertDialogDescription>
              Ratings, self-test answers, your style profile, links and testers’ picks. This can’t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className={TOUCH}>Keep it</AlertDialogCancel>
            <AlertDialogAction className={TOUCH} onClick={remove("/fidelity/data")}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
