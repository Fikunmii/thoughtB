import { useState, useEffect, useCallback } from "react";
import { authFetch } from "../auth/authService";
import { useIsMobile } from "../hooks/useIsMobile";
import { Button } from "@/components/ui/button";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";

const C = {
  bg: "var(--background)", gold: "var(--primary)", goldFaint: "color-mix(in srgb, var(--primary) 10%, transparent)",
  goldMuted: "var(--muted-foreground)", text: "var(--foreground)",
  textMuted: "color-mix(in srgb, var(--foreground) 50%, transparent)", border: "color-mix(in srgb, var(--primary) 18%, transparent)",
  surface: "var(--card)",
  stable: "var(--success)", shifting: "var(--primary)", transforming: "var(--destructive)",
};

const css = `
  @keyframes dt-fade { from{opacity:0;transform:translateY(8px);}to{opacity:1;transform:translateY(0);} }
  .dt-concept:hover { border-color: color-mix(in srgb, var(--primary) 50%, transparent) !important; }
  .dt-concept.active { border-color: var(--primary) !important; background: color-mix(in srgb, var(--primary) 8%, transparent) !important; }
`;

function inject() {
  if (!document.getElementById("dt-css")) {
    const s = document.createElement("style");
    s.id = "dt-css"; s.textContent = css;
    document.head.appendChild(s);
  }
}

// ── Mini sparkline using inline SVG ──────────────────────────────────────────
function Sparkline({ points, color, width = 80, height = 24 }) {
  if (!points || points.length < 2) return null;
  const vals = points.map(p => p.score || 0);
  const min  = Math.min(...vals);
  const max  = Math.max(...vals);
  const range = max - min || 1;
  const xs = points.map((_, i) => (i / (points.length - 1)) * width);
  const ys = vals.map(v => height - ((v - min) / range) * (height - 4) - 2);
  const d  = xs.map((x, i) => `${i === 0 ? "M" : "L"}${x},${ys[i]}`).join(" ");
  return (
    <svg width={width} height={height} style={{ overflow: "visible" }}>
      <path d={d} fill="none" style={{ stroke: color }} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" opacity={0.7} />
      <circle cx={xs[xs.length - 1]} cy={ys[ys.length - 1]} r={2.5} style={{ fill: color }} opacity={0.9} />
    </svg>
  );
}

// ── Full drift chart using SVG ────────────────────────────────────────────────
function DriftChart({ points, concept, narrative, direction, inflections }) {
  if (!points || points.length < 2) {
    return (
      <div style={{ padding: "40px 0", textAlign: "center", color: C.textMuted, fontSize: 13, fontStyle: "italic" }}>
        Not enough data to show drift for this concept yet.
      </div>
    );
  }

  const W = 600, H = 200, PAD = { top: 20, right: 20, bottom: 40, left: 40 };
  const cW = W - PAD.left - PAD.right;
  const cH = H - PAD.top  - PAD.bottom;

  const sorted = [...points].sort((a, b) => (a.date || "").localeCompare(b.date || ""));
  const scores = sorted.map(p => p.score || 0);
  const min = Math.min(...scores, 0);
  const max = Math.max(...scores, 1);

  const xScale = i  => PAD.left + (i / (sorted.length - 1)) * cW;
  const yScale = v  => PAD.top  + cH - ((v - min) / (max - min || 1)) * cH;

  const dirColor = direction === "stable" ? C.stable
                 : direction === "transforming" ? C.transforming
                 : direction === "shifting" ? C.gold
                 : C.textMuted;

  const pathD = sorted
    .map((p, i) => `${i === 0 ? "M" : "L"}${xScale(i)},${yScale(p.score || 0)}`)
    .join(" ");

  // Area fill below line
  const areaD = `${pathD} L${xScale(sorted.length - 1)},${PAD.top + cH} L${xScale(0)},${PAD.top + cH} Z`;

  // X axis labels — every N points
  const labelEvery = Math.max(1, Math.floor(sorted.length / 6));
  const xLabels = sorted
    .map((p, i) => ({ i, label: (p.date || "").slice(0, 7), x: xScale(i) }))
    .filter((_, i) => i % labelEvery === 0 || i === sorted.length - 1);

  // Y axis ticks
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map(v => ({
    y: yScale(min + v * (max - min)),
    label: Math.round((min + v * (max - min)) * 100),
  }));

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", overflow: "visible" }}>
        {/* Grid lines */}
        {yTicks.map((t, i) => (
          <g key={i}>
            <line x1={PAD.left} y1={t.y} x2={W - PAD.right} y2={t.y}
              style={{ stroke: "color-mix(in srgb, var(--primary) 8%, transparent)" }} strokeWidth={1} />
            <text x={PAD.left - 6} y={t.y + 4} textAnchor="end"
              fontSize={9} style={{ fill: C.textMuted }} fontFamily="Helvetica, sans-serif">
              {t.label}
            </text>
          </g>
        ))}

        {/* Area */}
        <path d={areaD} style={{ fill: dirColor }} fillOpacity={0.05} />

        {/* Line */}
        <path d={pathD} fill="none" style={{ stroke: dirColor }} strokeWidth={2}
          strokeLinecap="round" strokeLinejoin="round" opacity={0.8} />

        {/* Inflection points */}
        {(inflections || []).map((inf, i) => {
          const idx = sorted.findIndex(p => (p.date || "").startsWith(inf.date?.slice(0, 7) || ""));
          if (idx < 0) return null;
          return (
            <g key={i}>
              <circle cx={xScale(idx)} cy={yScale(sorted[idx].score || 0)}
                r={4} style={{ fill: dirColor }} opacity={0.9} />
              <line cx={xScale(idx)} x1={xScale(idx)} x2={xScale(idx)}
                y1={PAD.top} y2={PAD.top + cH}
                style={{ stroke: dirColor }} strokeWidth={1} strokeDasharray="3,3" opacity={0.3} />
            </g>
          );
        })}

        {/* Data points */}
        {sorted.map((p, i) => (
          <circle key={i}
            cx={xScale(i)} cy={yScale(p.score || 0)} r={2.5}
            style={{ fill: dirColor }} opacity={0.5} />
        ))}

        {/* X axis labels */}
        {xLabels.map(({ i, label, x }) => (
          <text key={i} x={x} y={H - 6} textAnchor="middle"
            fontSize={9} style={{ fill: C.textMuted }} fontFamily="Helvetica, sans-serif">
            {label}
          </text>
        ))}

        {/* Concept label */}
        <text x={PAD.left + 4} y={PAD.top + 14}
          fontSize={12} style={{ fill: dirColor }} fontFamily="var(--font-sans)"
          fontStyle="italic" opacity={0.7}>
          {concept}
        </text>
      </svg>

      {/* Direction badge */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 4 }}>
        <span style={{
          padding: "2px 10px",
          background: `color-mix(in srgb, ${dirColor} 9%, transparent)`,
          border: `1px solid color-mix(in srgb, ${dirColor} 33%, transparent)`,
          borderRadius: 10, fontSize: 10, color: dirColor,
          letterSpacing: "0.1em", textTransform: "uppercase",
        }}>{direction === "unassessed" || !direction ? "not enough data" : direction}</span>
        {narrative && (
          <span style={{ color: C.textMuted, fontSize: 12, fontStyle: "italic", lineHeight: 1.5 }}>
            {narrative}{direction && direction !== "unassessed" && " (unreviewed)"}
          </span>
        )}
      </div>

      {/* Inflection list */}
      {inflections?.length > 0 && (
        <div style={{ marginTop: 14 }}>
          <div style={{ color: C.goldMuted, fontSize: 10, letterSpacing: "0.12em", marginBottom: 6 }}>INFLECTION POINTS</div>
          {inflections.map((inf, i) => (
            <div key={i} style={{
              display: "flex", gap: 12, padding: "6px 0",
              borderBottom: `1px solid ${C.border}`, fontSize: 12,
            }}>
              <span style={{ color: C.goldMuted, width: 60, flexShrink: 0 }}>{inf.date}</span>
              <span style={{ color: C.textMuted, lineHeight: 1.5 }}>{inf.quote && <q className="font-editorial">{inf.quote}</q>} {inf.description}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Concept list item ─────────────────────────────────────────────────────────
function ConceptItem({ concept, isActive, onClick }) {
  const dirColor = concept.overall_direction === "stable"       ? C.stable
                 : concept.overall_direction === "transforming" ? C.transforming
                 : concept.overall_direction === "unassessed"   ? C.textMuted
                 : C.gold;
  return (
    <div
      className={`dt-concept${isActive ? " active" : ""}`}
      onClick={onClick}
      style={{
        padding: "10px 14px",
        borderBottom: `1px solid ${C.border}`,
        borderLeft: `3px solid ${isActive ? C.gold : "transparent"}`,
        cursor: "pointer", transition: "all 0.15s",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
        <span style={{ color: isActive ? C.gold : C.text, fontSize: 13 }}>{concept.label}</span>
        {concept.points?.length > 1 && <Sparkline points={concept.points} color={dirColor} />}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <span style={{
          padding: "1px 7px", borderRadius: 8, fontSize: 9,
          color: dirColor, border: `1px solid color-mix(in srgb, ${dirColor} 27%, transparent)`,
          textTransform: "uppercase", letterSpacing: "0.08em",
        }}>{concept.overall_direction === "unassessed" || !concept.overall_direction ? "not enough data" : concept.overall_direction}</span>
        <span style={{ color: C.textMuted, fontSize: 10 }}>{concept.entry_count || 0} entries</span>
      </div>
    </div>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────
export default function ConceptDriftTimeline({ params }) {
  inject();
  const isMobile = useIsMobile();
  const [mobileShowList, setMobileShowList] = useState(true);

  const [concepts,  setConcepts]  = useState([]);
  const [active,    setActive]    = useState(null);
  const [driftData, setDriftData] = useState(null);
  const [loading,   setLoading]   = useState(true);
  const [driftLoading, setDriftLoading] = useState(false);
  const [loadError,  setLoadError]  = useState(false);
  const [driftError, setDriftError] = useState(false);

  // Load concept list + their drift metadata
  const fetchConcepts = useCallback(() => {
    authFetch(`${API}/concepts?limit=50`)
      .then(r => { if (!r.ok) throw new Error("concepts request failed"); return r.json(); })
      .then(d => {
        const raw = d.concepts || [];
        // Build lightweight sparkline data from stability_score array if available
        const enriched = raw.map(c => ({
          ...c,
          points: c.drift_points || [], // never invent points: no data means no line
          overall_direction: c.drift_direction || "unassessed",
        }));
        setConcepts(enriched);
        const asked = enriched.find(c => c.label === params?.concept);
        setActive(asked || enriched[0] || null);
        if (asked) setMobileShowList(false);
      })
      .catch(() => { setConcepts([]); setActive(null); setLoadError(true); })
      .finally(() => setLoading(false));
  }, [params?.concept]);

  useEffect(() => { fetchConcepts(); }, [fetchConcepts]);

  const retry = () => { setLoading(true); setLoadError(false); fetchConcepts(); };

  // Load full drift data when concept is selected
  const loadDrift = useCallback(async (concept) => {
    if (!concept) return;
    setDriftLoading(true);
    setDriftError(false);
    try {
      const res = await authFetch(`${API}/concepts/${encodeURIComponent(concept.label)}/drift`);
      if (!res.ok) throw new Error("drift request failed");
      setDriftData(await res.json());
    } catch {
      setDriftData(null);
      setDriftError(true);
    } finally {
      setDriftLoading(false);
    }
  }, []);

  useEffect(() => { if (active) loadDrift(active); }, [active, loadDrift]);

  if (loading) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%", color: C.goldMuted, fontSize: 14, fontFamily: "var(--font-sans)" }}>
        Loading concept drift…
      </div>
    );
  }

  // Real data only: an empty list or a failed request is stated plainly.
  if (loadError || concepts.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
        <div className="font-editorial text-xl italic text-primary">
          {loadError ? "Couldn't load your concepts" : "No concepts yet"}
        </div>
        <p className="max-w-sm text-sm text-muted-foreground">
          {loadError
            ? "Something went wrong reaching the server. Your entries are safe."
            : "Concepts appear as you write. Once an idea has come up in several entries, you can see how your thinking about it has shifted."}
        </p>
        {loadError && <Button type="button" variant="outline" onClick={retry}>Try again</Button>}
      </div>
    );
  }

  return (
    <div style={{ display: "flex", height: "100%", fontFamily: "var(--font-sans)", color: C.text }}>

      {/* Left — concept list */}
      {(!isMobile || mobileShowList) && (
      <div style={{ width: isMobile ? "100%" : 260, flexShrink: 0, borderRight: `1px solid ${C.border}`, display: "flex", flexDirection: "column", background: "color-mix(in srgb, var(--background) 50%, transparent)" }}>
        <div style={{ padding: "14px 16px", borderBottom: `1px solid ${C.border}` }}>
          <div style={{ color: C.gold, fontSize: 13 }}>Concept Drift</div>
          <div style={{ color: C.textMuted, fontSize: 11, marginTop: 2 }}>How your thinking has shifted</div>
        </div>
        <div style={{ flex: 1, overflowY: "auto" }}>
          {concepts.map((c, i) => (
            <ConceptItem
              key={i}
              concept={c}
              isActive={active?.label === c.label}
              onClick={() => { setActive(c); setMobileShowList(false); }}
            />
          ))}
        </div>
      </div>
      )}

      {/* Right — drift chart */}
      {(!isMobile || !mobileShowList) && (
      <div style={{ flex: 1, overflowY: "auto", padding: isMobile ? "16px 16px" : "28px 36px" }}>
        {isMobile && (
          <button onClick={() => setMobileShowList(true)} style={{
            background: "none", border: `1px solid ${C.border}`, borderRadius: 3,
            color: C.gold, fontFamily: "inherit", fontSize: 12,
            cursor: "pointer", padding: "8px 14px", minHeight: 44, marginBottom: 16,
          }}>← Concepts</button>
        )}
        {active ? (
          <div style={{ maxWidth: 720, animation: "dt-fade 0.3s ease" }}>
            <div style={{ marginBottom: 20 }}>
              <div style={{ color: C.goldMuted, fontSize: 10, letterSpacing: "0.14em", marginBottom: 4 }}>CONCEPT DRIFT</div>
              <div style={{ fontSize: 24, color: C.gold, fontStyle: "italic" }}>{active.label}</div>
              {active.entry_count > 0 && (
                <div style={{ color: C.textMuted, fontSize: 12, marginTop: 3 }}>
                  {active.entry_count} entries &nbsp;·&nbsp;
                  First seen: {active.first_seen?.slice(0, 10) || "unknown"}
                </div>
              )}
            </div>

            {driftLoading ? (
              <div style={{ color: C.textMuted, fontSize: 13, fontStyle: "italic", padding: "20px 0" }}>Analysing drift…</div>
            ) : driftError ? (
              <div style={{ color: C.textMuted, fontSize: 13, fontStyle: "italic", padding: "20px 0" }}>
                Couldn't load the drift for this concept. Select it again to retry.
              </div>
            ) : driftData ? (
              <DriftChart
                points={driftData.points || active.points}
                concept={active.label}
                narrative={driftData.narrative}
                direction={driftData.overall_direction || active.overall_direction}
                inflections={driftData.inflection_points}
              />
            ) : null}
          </div>
        ) : (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%", color: C.textMuted, fontSize: 14, fontStyle: "italic" }}>
            Select a concept to see how it has shifted over time
          </div>
        )}
      </div>
      )}
    </div>
  );
}
