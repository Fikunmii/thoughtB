import { useState, useEffect, useRef, useCallback } from "react";
import { select } from "d3-selection";
import { authFetch } from "../auth/authService";
import { useIsMobile } from "../hooks/useIsMobile";
import SplitPane from "../components/SplitPane";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";

const C = {
  bg: "var(--background)", gold: "var(--primary)", goldFaint: "color-mix(in srgb, var(--primary) 10%, transparent)",
  goldMuted: "var(--muted-foreground)", text: "var(--foreground)",
  textMuted: "color-mix(in srgb, var(--foreground) 50%, transparent)", border: "color-mix(in srgb, var(--primary) 18%, transparent)",
  surface: "var(--card)",
  high: "var(--destructive)", mid: "var(--primary)", low: "var(--success)",
};

const css = `
  @keyframes cw-fade { from { opacity:0; transform:translateY(8px); } to { opacity:1; transform:translateY(0); } }
  .cw-row:hover { background: color-mix(in srgb, var(--primary) 5%, transparent) !important; cursor: pointer; }
  .cw-list-pane { min-width: 0; border-right: 1px solid color-mix(in srgb, var(--primary) 16%, transparent); }
  .cw-detail-pane { min-width: 0; }
  .cw-map-svg { display: block; width: 100%; max-width: 380px; height: auto; overflow: visible; }
  .cw-row:focus-visible { outline: 2px solid color-mix(in srgb, var(--primary) 75%, transparent); outline-offset: -2px; }
  @media (prefers-reduced-motion: reduce) {
    .cw-row, .cw-row * { transition: none !important; animation: none !important; }
    .cw-fade { animation: none !important; }
  }
`;

function injectStyles() {
  if (!document.getElementById("cw-styles")) {
    const el = document.createElement("style");
    el.id = "cw-styles"; el.textContent = css;
    document.head.appendChild(el);
  }
}

function tensionColor(score) {
  if (score >= 0.7) return C.high;
  if (score >= 0.4) return C.mid;
  return C.low;
}

function TensionBar({ score }) {
  const pct   = Math.round(score * 100);
  const color = tensionColor(score);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <div style={{ flex: 1, height: 4, background: "color-mix(in srgb, var(--primary) 10%, transparent)", borderRadius: 2 }}>
        <div style={{ height: "100%", width: `${pct}%`, background: color, borderRadius: 2, transition: "width 0.8s ease" }} />
      </div>
      <span style={{ color, fontSize: 11, width: 30, textAlign: "right" }}>{pct}%</span>
    </div>
  );
}

// ── Radial map using D3 ───────────────────────────────────────────────────────
function RadialMap({ pairs, onSelect }) {
  const svgRef = useRef(null);

  useEffect(() => {
    if (!svgRef.current || !pairs.length) return;
    const W = 380, H = 380, cx = W / 2, cy = H / 2, R = 140;

   const svg = select(svgRef.current);
    svg.selectAll("*").remove();
    svg.attr("viewBox", `0 0 ${W} ${H}`)
       .attr("width", W).attr("height", H)
       .style("display", "block");

    const nodeSet = new Set(pairs.flatMap(p => [p.concept_a, p.concept_b]));
    const nodeArr = Array.from(nodeSet);
    const angle = (i) => (i / nodeArr.length) * 2 * Math.PI - Math.PI / 2;
    const pos = (label) => {
      const i = nodeArr.indexOf(label);
      return { x: cx + R * Math.cos(angle(i)), y: cy + R * Math.sin(angle(i)) };
    };

    // Invisible hit-area lines (wider, easier to click)
    pairs.forEach(p => {
      const a = pos(p.concept_a), b = pos(p.concept_b);
      svg.append("line")
        .attr("x1", a.x).attr("y1", a.y)
        .attr("x2", b.x).attr("y2", b.y)
        .style("stroke", "transparent")
        .attr("stroke-width", 14)
        .style("cursor", "pointer")
        .on("click", (event) => { event.stopPropagation(); onSelect(p); });
    });

    // Visible lines
    pairs.forEach(p => {
      const a = pos(p.concept_a), b = pos(p.concept_b);
      svg.append("line")
        .attr("x1", a.x).attr("y1", a.y)
        .attr("x2", b.x).attr("y2", b.y)
        .style("stroke", tensionColor(p.tension_score))
        .attr("stroke-width", 1.5)
        .attr("stroke-opacity", 0.5)
        .style("pointer-events", "none");
    });

    // Nodes — large hit area + visible circle
    nodeArr.forEach(label => {
      const { x, y } = pos(label);
      const pairs_for_node = pairs.filter(p => p.concept_a === label || p.concept_b === label);
      const g = svg.append("g").style("cursor", "pointer");

      // Invisible large hit area
      g.append("circle")
        .attr("cx", x).attr("cy", y).attr("r", 20)
        .style("fill", "transparent")
        .on("click", (event) => {
          event.stopPropagation();
          // Select the highest-tension pair involving this node
          const best = pairs_for_node.sort((a,b) => b.tension_score - a.tension_score)[0];
          if (best) onSelect(best);
        });

      // Visible circle
      g.append("circle")
        .attr("cx", x).attr("cy", y).attr("r", 7)
        .style("fill", "color-mix(in srgb, var(--primary) 35%, transparent)")
        .style("stroke", C.gold).attr("stroke-width", 1)
        .style("pointer-events", "none");

      const textAnchor = x < cx - 10 ? "end" : x > cx + 10 ? "start" : "middle";
      const dx = x < cx - 10 ? -14 : x > cx + 10 ? 14 : 0;
      const dy = y < cy - 10 ? -14 : 16;

      g.append("text")
        .text(label.length > 18 ? label.slice(0, 16) + "…" : label)
        .attr("x", x + dx).attr("y", y + dy)
        .attr("text-anchor", textAnchor)
        .attr("font-size", 11)
        .attr("font-family", "var(--font-sans)")
        .style("fill", C.goldMuted)
        .style("pointer-events", "none");
    });

  }, [pairs, onSelect]);

  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: "100%", height: "100%" }}>
      <svg ref={svgRef} className="cw-map-svg" />
    </div>
  );
}

// ── Detail panel ──────────────────────────────────────────────────────────────
function DetailPanel({ pair, onResolved, isMobile, onBack }) {
  const [analysis,    setAnalysis]    = useState(null);
  const [analyzing,   setAnalyzing]   = useState(false);
  const [resolving,   setResolving]   = useState(false);
  const [resolved,    setResolved]    = useState(false);
  const [chosenPath,  setChosenPath]  = useState(null);
  const [customNote,  setCustomNote]  = useState("");
  const [evidence,    setEvidence]    = useState(null);   // {status, confidence, evidence:[{quote,created_at}]}
  const [reviewing,   setReviewing]   = useState(false);

  // Fetch the quotes/entries the AI based this tension on
  useEffect(() => {
    setEvidence(null);
    if (!pair) return;
    const qs = new URLSearchParams({ concept_a: pair.concept_a, concept_b: pair.concept_b, type: "CONTRADICTS" });
    authFetch(`${API}/relationships/evidence?${qs}`)
      .then(r => (r.ok ? r.json() : null))
      .then(d => setEvidence(d))
      .catch(() => setEvidence(null));
  }, [pair]);

  const handleReview = async (status) => {
    setReviewing(true);
    try {
      const r = await authFetch(`${API}/relationships/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ concept_a: pair.concept_a, concept_b: pair.concept_b, type: "CONTRADICTS", status }),
      });
      if (!r.ok) throw new Error("review failed");
      if (status === "rejected") onResolved?.(pair);          // rejected tensions disappear from the list
      else setEvidence(ev => ({ ...(ev || {}), status }));
    } catch (e) {
      console.error("Review failed", e);
    } finally {
      setReviewing(false);
    }
  };

  // Fetch analysis whenever pair changes
  useEffect(() => {
    setAnalysis(null); setResolved(false); setChosenPath(null); setCustomNote("");
    if (!pair) return;
    setAnalyzing(true);
    authFetch(`${API}/contradictions/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ concept_a: pair.concept_a, concept_b: pair.concept_b }),
    })
      .then(r => r.json())
      .then(d => setAnalysis(d))
      .catch(() => setAnalysis({ why_contradiction: "Could not load analysis.", resolution_paths: [] }))
      .finally(() => setAnalyzing(false));
  }, [pair]);

  if (!pair) {
    if (isMobile) return null;
    return (
      <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", color: C.textMuted, fontSize: 14, fontStyle: "italic" }}>
        Select a tension to examine it
      </div>
    );
  }

  const handleResolve = async () => {
    const note = chosenPath
      ? `${chosenPath.title}: ${chosenPath.description}${customNote ? " — " + customNote : ""}`
      : customNote.trim() || (analysis?.resolution_paths?.[0]
          ? `${analysis.resolution_paths[0].title}: ${analysis.resolution_paths[0].description}`
          : "Acknowledged and resolved.");
    setResolving(true);
    try {
      await authFetch(`${API}/contradictions/resolve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ concept_a: pair.concept_a, concept_b: pair.concept_b, resolution_note: note }),
      });
      setResolved(true);
      onResolved?.(pair);
    } catch (e) {
      console.error("Resolve failed", e);
    } finally {
      setResolving(false);
    }
  };

  if (resolved) {
    return (
      <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 32, gap: 12 }}>
        <div style={{ fontSize: 32, color: C.gold }}>✓</div>
        <div style={{ color: C.text, fontSize: 16, fontStyle: "italic" }}>Tension resolved</div>
        <div style={{ color: C.textMuted, fontSize: 12 }}>{pair.concept_a} ⟷ {pair.concept_b}</div>
      </div>
    );
  }

  return (
    <div className="cw-detail-pane" style={{ flex: 1, padding: isMobile ? "16px 16px" : "28px 32px", overflowY: "auto", animation: "cw-fade 0.3s ease" }}>
      {isMobile && (
        <button onClick={onBack} style={{
          background: "none", border: `1px solid ${C.border}`, borderRadius: 3,
          color: C.gold, fontFamily: "inherit", fontSize: 12,
          cursor: "pointer", padding: "8px 14px", minHeight: 44, marginBottom: 16,
        }}>← Tensions</button>
      )}
      {/* Header */}
      <div style={{ color: C.goldMuted, fontSize: 10, letterSpacing: "0.14em", marginBottom: 10 }}>ACTIVE TENSION</div>
      <div style={{ fontSize: 20, color: C.text, fontStyle: "italic", marginBottom: 8 }}>
        {pair.concept_a}
        <span style={{ color: C.goldMuted, fontSize: 14, margin: "0 10px" }}>⟷</span>
        {pair.concept_b}
      </div>
      <div style={{ marginBottom: 20 }}><TensionBar score={pair.tension_score} /></div>

      {/* Evidence: what the AI based this on */}
      {evidence && (
        <div style={{ marginBottom: 20 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
            <div style={{ color: C.goldMuted, fontSize: 10, letterSpacing: "0.12em" }}>WHAT YOU WROTE</div>
            <Badge variant={evidence.status === "confirmed" ? "primary" : "outline"}>
              {evidence.status === "confirmed" ? "Confirmed by you" : "AI-detected · unreviewed"}
            </Badge>
          </div>
          {evidence.evidence?.filter(x => x.quote).length > 0 ? (
            evidence.evidence.filter(x => x.quote).map((x, i) => (
              <div key={i} style={{ padding: "10px 14px", marginBottom: 8, background: C.goldFaint, border: `1px solid ${C.border}`, borderRadius: 3 }}>
                <div style={{ color: C.text, fontSize: 13, lineHeight: 1.6, fontStyle: "italic" }}>“{x.quote}”</div>
                {x.created_at && (
                  <div style={{ color: C.textMuted, fontSize: 11, marginTop: 4 }}>
                    {new Date(x.created_at).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })}
                  </div>
                )}
              </div>
            ))
          ) : (
            <div style={{ color: C.textMuted, fontSize: 12, fontStyle: "italic" }}>No direct quote was recorded for this tension.</div>
          )}
          <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
            {evidence.status !== "confirmed" && (
              <button onClick={() => handleReview("confirmed")} disabled={reviewing} style={{
                flex: 1, padding: "8px 0", background: "transparent", border: `1px solid ${C.gold}`,
                borderRadius: 3, color: C.gold, fontSize: 12, cursor: "pointer", fontFamily: "var(--font-sans)",
              }}>This is a real tension</button>
            )}
            <button onClick={() => handleReview("rejected")} disabled={reviewing} style={{
              flex: 1, padding: "8px 0", background: "transparent", border: `1px solid ${C.border}`,
              borderRadius: 3, color: C.textMuted, fontSize: 12, cursor: "pointer", fontFamily: "var(--font-sans)",
            }}>Not a real tension</button>
          </div>
        </div>
      )}

      {/* Why it contradicts */}
      <div style={{ marginBottom: 20 }}>
        <div style={{ color: C.goldMuted, fontSize: 10, letterSpacing: "0.12em", marginBottom: 8 }}>WHY THESE BELIEFS ARE IN TENSION</div>
        {analyzing ? (
          <div style={{ color: C.textMuted, fontSize: 13, fontStyle: "italic" }}>Analysing your journal…</div>
        ) : (
          <div style={{
            padding: "14px 16px", background: C.goldFaint,
            border: `1px solid ${C.border}`,
            borderLeft: `3px solid ${tensionColor(pair.tension_score)}`,
            borderRadius: 3, color: C.text, fontSize: 14, lineHeight: 1.7, fontStyle: "italic",
          }}>
            {analysis?.why_contradiction || "—"}
          </div>
        )}
      </div>

      {/* Resolution paths */}
      {!analyzing && analysis?.resolution_paths?.length > 0 && (
        <div style={{ marginBottom: 20 }}>
          <div style={{ color: C.goldMuted, fontSize: 10, letterSpacing: "0.12em", marginBottom: 10 }}>HOW YOU MIGHT RESOLVE THIS</div>
          {analysis.resolution_paths.map((path, i) => {
            const isChosen = chosenPath?.title === path.title;
            return (
              <div key={i} onClick={() => setChosenPath(isChosen ? null : path)} style={{
                padding: "12px 14px", marginBottom: 8,
                background: isChosen ? "color-mix(in srgb, var(--primary) 12%, transparent)" : C.goldFaint,
                border: `1px solid ${isChosen ? C.gold : C.border}`,
                borderRadius: 3, cursor: "pointer",
                transition: "all 0.15s ease",
              }}>
                <div style={{ color: isChosen ? C.gold : C.text, fontSize: 13, fontWeight: 500, marginBottom: 4 }}>
                  {isChosen ? "✓ " : ""}{path.title}
                </div>
                <div style={{ color: C.textMuted, fontSize: 12, lineHeight: 1.6 }}>{path.description}</div>
              </div>
            );
          })}
        </div>
      )}

      {/* Custom note */}
      <div style={{ marginBottom: 16 }}>
        <textarea
          value={customNote}
          onChange={e => setCustomNote(e.target.value)}
          placeholder={chosenPath ? "Add your own thoughts on this path… (optional)" : "Or write your own resolution…"}
          style={{
            width: "100%", minHeight: 70, background: C.goldFaint,
            border: `1px solid ${C.border}`, borderRadius: 3,
            color: C.text, fontSize: 13, padding: "10px 12px",
            fontFamily: "var(--font-sans)", resize: "vertical",
            boxSizing: "border-box",
          }}
        />
      </div>

      {/* Resolve button */}
      <button
        onClick={handleResolve}
        disabled={resolving || analyzing}
        style={{
          width: "100%", padding: "10px 0",
          background: analyzing ? "transparent" : C.gold,
          border: `1px solid ${C.gold}`, borderRadius: 3,
          color: analyzing ? C.goldMuted : "var(--primary-foreground)",
          fontSize: 13, cursor: (resolving || analyzing) ? "not-allowed" : "pointer",
          fontFamily: "var(--font-sans)", letterSpacing: "0.08em",
        }}
      >
        {resolving ? "Resolving…" : "Mark as resolved"}
      </button>
    </div>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────
export default function ContradictionWorkflow() {
  injectStyles();
  const isMobile = useIsMobile();

  const [pairs,   setPairs]   = useState([]);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [view,    setView]    = useState("map"); // map | list

  const fetchPairs = useCallback(() => {
    authFetch(`${API}/graph`)
      .then(r => { if (!r.ok) throw new Error("graph request failed"); return r.json(); })
      .then(d => {
        // Extract contradiction pairs from full graph
        const contradictions = (d.edges || [])
          .filter(e => e.type === "CONTRADICTS" && e.source !== e.target)
          .map(e => ({
            concept_a:    e.source,
            concept_b:    e.target,
            tension_score: e.tension_score || e.weight || 0.5,
          }));
        // Deduplicate (A⟷B same as B⟷A)
        const seen = new Set();
        const unique = contradictions.filter(p => {
          const key = [p.concept_a, p.concept_b].sort().join("|||");
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
        setPairs(unique);
      })
      .catch(() => { setPairs([]); setLoadError(true); })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { fetchPairs(); }, [fetchPairs]);

  const retry = () => { setLoading(true); setLoadError(false); fetchPairs(); };

  if (loading) {
    return <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%", color: C.goldMuted, fontSize: 14, fontFamily: "var(--font-sans)" }}>Loading contradictions…</div>;
  }

  // Real data only: an empty list or a failed request is stated plainly, never replaced by sample tensions.
  if (loadError || pairs.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
        <div className="font-editorial text-xl italic text-primary">
          {loadError ? "Couldn't load your tensions" : "No tensions yet"}
        </div>
        <p className="max-w-sm text-sm text-muted-foreground">
          {loadError
            ? "Something went wrong reaching the server. Your entries are safe."
            : "A tension appears when your entries pull in opposite directions, for example wanting freedom while valuing commitment. Keep writing and they will surface here, each with the words that raised it."}
        </p>
        {loadError && <Button type="button" variant="outline" onClick={retry}>Try again</Button>}
      </div>
    );
  }

  return (
    <div style={{ display: "flex", height: "100%", fontFamily: "var(--font-sans)", color: C.text }}>

      <SplitPane id="contradictions" disabled={isMobile} defaultSize={480} minSize={320} maxSize={720}
        left={(!isMobile || !selected) && (
      <div className="cw-list-pane" style={{
        width: "100%", height: "100%", flexShrink: 0,
        display: "flex", flexDirection: "column",
      }}>
        {/* Header */}
        <div style={{ padding: "16px 20px", borderBottom: `1px solid ${C.border}`, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div>
            <span style={{ color: C.gold, fontSize: 14 }}>Contradiction Map</span>
            <span style={{ color: C.textMuted, fontSize: 11, marginLeft: 10 }}>{pairs.length} active tensions</span>
          </div>
          <div style={{ display: "flex", gap: 6 }}>
            {["map","list"].map(v => (
              <button key={v} onClick={() => setView(v)} style={{
                padding: "3px 10px", background: view === v ? C.goldFaint : "none",
                border: `1px solid ${view === v ? C.gold : C.border}`,
                borderRadius: 10, color: view === v ? C.gold : C.textMuted,
                fontSize: 10, cursor: "pointer", fontFamily: "inherit",
                letterSpacing: "0.1em", textTransform: "uppercase",
              }}>{v}</button>
            ))}
          </div>
        </div>

        {view === "map" ? (
          <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
            <RadialMap pairs={pairs} onSelect={setSelected} />
          </div>
        ) : (
          <div style={{ flex: 1, overflowY: "auto" }}>
            {pairs
              .slice()
              .sort((a, b) => b.tension_score - a.tension_score)
              .map((p, i) => {
                const isSelected = selected?.concept_a === p.concept_a && selected?.concept_b === p.concept_b;
                return (
                  <div
                    key={i}
                    className="cw-row"
                    onClick={() => setSelected(isSelected ? null : p)}
                    style={{
                      padding: "14px 20px",
                      borderBottom: `1px solid ${C.border}`,
                      background: isSelected ? C.goldFaint : "transparent",
                      borderLeft: `3px solid ${isSelected ? C.gold : "transparent"}`,
                      transition: "all 0.15s",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
                      <div style={{ fontSize: 13 }}>
                        <span style={{ color: C.gold }}>{p.concept_a}</span>
                        <span style={{ color: C.goldMuted, margin: "0 8px", fontSize: 11 }}>⟷</span>
                        <span style={{ color: C.gold }}>{p.concept_b}</span>
                      </div>
                    </div>
                    <TensionBar score={p.tension_score} />
                  </div>
                );
              })}
          </div>
        )}
      </div>
      )}>

      {/* Right — detail */}
      {(!isMobile || selected) && (
      <DetailPanel
        pair={selected}
        isMobile={isMobile}
        onBack={() => setSelected(null)}
        onResolved={p => { setPairs(prev => prev.filter(x => !(x.concept_a === p.concept_a && x.concept_b === p.concept_b))); setSelected(null); }}
      />
      )}
      </SplitPane>
    </div>
  );
}
