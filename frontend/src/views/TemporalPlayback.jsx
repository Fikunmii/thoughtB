import { useEffect, useRef, useState, useCallback } from "react";
import { select } from "d3-selection";
import { zoom } from "d3-zoom";
import { drag } from "d3-drag";
import {
  forceSimulation,
  forceLink,
  forceManyBody,
  forceCenter,
  forceCollide
} from "d3-force";
import { authFetch } from "../auth/authService";
import { GraphSkeleton } from "../components/ErrorBoundary";
import DataState from "../components/DataState";

import PersonOnDate from "@/components/PersonOnDate";
const API = import.meta.env.VITE_API_URL || "http://localhost:8000";

const C = {
  gold: "var(--primary)", goldFaint: "color-mix(in srgb, var(--primary) 10%, transparent)", goldMuted: "var(--muted-foreground)",
  text: "var(--foreground)", textMuted: "var(--muted-foreground)",
  border: "var(--border)", surface: "var(--card)",
  nodeTypes: { Concept: "var(--primary)", Person: "var(--chart-5)", Source: "var(--info)", LifeContext: "var(--success)" },
  edgeTypes: { REINFORCES: "color-mix(in srgb, var(--success) 50%, transparent)", CONTRADICTS: "color-mix(in srgb, var(--destructive) 50%, transparent)", EVOLVED_INTO: "color-mix(in srgb, var(--primary) 50%, transparent)", INTRODUCED: "color-mix(in srgb, var(--info) 50%, transparent)", CATALYZED: "color-mix(in srgb, var(--info) 50%, transparent)" },
};

const css = `
  @keyframes tp-fade { from { opacity:0 } to { opacity:1 } }
  @keyframes tp-pulse { 0%,100%{opacity:0.5} 50%{opacity:1} }
  .tp-scrubber::-webkit-slider-thumb {
    -webkit-appearance: none; width: 18px; height: 18px;
    background: var(--primary); border-radius: 50%; cursor: pointer;
    box-shadow: 0 0 8px color-mix(in srgb, var(--primary) 50%, transparent);
  }
  .tp-scrubber { -webkit-appearance: none; height: 3px; outline: none; border-radius: 2px; }
`;

function inject() {
  if (!document.getElementById("tp-styles")) {
    const el = document.createElement("style"); el.id = "tp-styles"; el.textContent = css;
    document.head.appendChild(el);
  }
}

export default function TemporalPlayback({ onNavigate }) {
  useEffect(() => { inject(); }, []);
  const svgRef        = useRef(null);
  const simRef        = useRef(null);
  const [allData,     setAllData]     = useState(null);
  const [loading,     setLoading]     = useState(true);
  const [sliderVal,   setSliderVal]   = useState(100);  // 0–100 pct of timeline
  const [picked, setPicked] = useState(null); // a person node
  const [playing,     setPlaying]     = useState(false);
  const [speed,       setSpeed]       = useState(1);    // 1x, 2x, 5x
  const playRef = useRef(null);
  const [loadError, setLoadError] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      const res = await authFetch(`${API}/temporal-data`);
      if (!res.ok) throw new Error();
      const d = await res.json();
      setAllData(d?.all_dates?.length ? d : null); // null = nothing to replay yet
    } catch {
      setAllData(null);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const retry = () => { setLoading(true); setLoadError(false); fetchData(); };

  // ── Compute graph snapshot at a given slider percentage ─────────────────────
  const getSnapshot = useCallback((pct) => {
    if (!allData) return { nodes: [], edges: [] };
    const sorted = [...allData.all_dates].sort();
    const idx    = Math.max(0, Math.min(sorted.length - 1, Math.floor(pct / 100 * (sorted.length - 1))));
    const cutoff = sorted[idx];
    // setCurrentDate handled by drawGraph

    const activeNodes = allData.nodes.filter(n => n.first_seen <= cutoff);
    const activeNodeIds = new Set(activeNodes.map(n => n.id));
    // Copies: d3 forceLink replaces source/target ids with node objects.
    const activeEdges   = allData.edges
      .filter(e => e.first_observed <= cutoff && activeNodeIds.has(e.source) && activeNodeIds.has(e.target))
      .map(e => ({ ...e }));
    return { nodes: activeNodes, edges: activeEdges };
  }, [allData]);

  // ── Draw graph ───────────────────────────────────────────────────────────────
  const drawGraph = useCallback((pct) => {
    const el = svgRef.current;
    if (!el || !allData) return;
    const { nodes, edges } = getSnapshot(pct);

    const W = el.clientWidth  || 800;
    const H = el.clientHeight || 500;

    select(el).selectAll("*").remove();
    const svg = select(el).attr("width", W).attr("height", H);
    svg.append("defs").append("style").text(css);

    const g = svg.append("g");
    select(el).call(
      zoom().scaleExtent([0.2, 4]).on("zoom", e => g.attr("transform", e.transform))
    );

    if (nodes.length === 0) {
      svg.append("text")
        .attr("x", W / 2).attr("y", H / 2)
        .attr("text-anchor", "middle")
        .style("fill", "color-mix(in srgb, var(--primary) 40%, transparent)")
        .attr("font-family", "var(--font-sans)")
        .attr("font-size", 14)
        .text("No concepts existed yet at this point in time");
      return;
    }

    if (simRef.current) simRef.current.stop();

    const sim = forceSimulation(nodes)
      .force("link", forceLink(edges).id(d => d.id).distance(90).strength(0.4))
      .force("charge", forceManyBody().strength(-120))
      .force("center", forceCenter(W / 2, H / 2))
      .force("collide", forceCollide(30));

    simRef.current = sim;

    const link = g.append("g").selectAll("line")
      .data(edges).join("line")
      .style("stroke", d => C.edgeTypes[d.type] || "color-mix(in srgb, var(--primary) 30%, transparent)")
      .attr("stroke-width", d => d.type === "CONTRADICTS" ? 2 : 1.2)
      .attr("stroke-dasharray", d => d.type === "EVOLVED_INTO" ? "6,3" : "none");

    const nodeG = g.append("g").selectAll("g")
      .data(nodes).join("g")
      .call(drag()
        .on("start", (e, d) => { if (!e.active) sim.alphaTarget(0.3).restart(); d.fx = d.x; d.fy = d.y; })
        .on("drag",  (e, d) => { d.fx = e.x; d.fy = e.y; })
        .on("end",   (e, d) => { if (!e.active) sim.alphaTarget(0); d.fx = null; d.fy = null; })
      );

    nodeG.filter(d => d.type === "Person")
      .style("cursor", "pointer")
      .on("click", (_, d) => setPicked({ id: d.id, name: d.label || d.name }));

    nodeG.append("circle")
      .attr("r", d => d.type === "Concept" ? 6 + (d.frequency || 1) * 2 : 8)
      .style("fill", d => `color-mix(in srgb, ${C.nodeTypes[d.type] || C.gold} 20%, transparent)`)
      .style("stroke", d => C.nodeTypes[d.type] || C.gold)
      .attr("stroke-width", 1.5);

    nodeG.append("text")
      .attr("dy", -12).attr("text-anchor", "middle")
      .style("fill", d => C.nodeTypes[d.type] || C.gold)
      .attr("font-size", 11)
      .attr("font-family", "var(--font-sans)")
      .text(d => d.label || d.name);

    sim.on("tick", () => {
      link.attr("x1", d => d.source.x).attr("y1", d => d.source.y)
          .attr("x2", d => d.target.x).attr("y2", d => d.target.y);
      nodeG.attr("transform", d => `translate(${d.x},${d.y})`);
    });
  }, [allData, getSnapshot]);

  useEffect(() => { if (allData) drawGraph(sliderVal); }, [allData, sliderVal, drawGraph]);

  // ── Playback ─────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (playing) {
      playRef.current = setInterval(() => {
        setSliderVal(v => {
          if (v >= 100) { setPlaying(false); return 100; }
          return Math.min(100, v + speed * 0.5);
        });
      }, 50);
    } else {
      clearInterval(playRef.current);
    }
    return () => clearInterval(playRef.current);
  }, [playing, speed]);

  if (loading) return <GraphSkeleton />;

  if (loadError) {
    return <DataState title="Couldn't load your timeline" onRetry={retry}>Something went wrong reaching the server. Your entries are safe.</DataState>;
  }
  if (!allData) {
    return <DataState title="Nothing to replay yet">Time travel replays how your graph grew, entry by entry. Write a few entries and come back.</DataState>;
  }

  const isConcept = n => n.type === "Concept";
  const totalNodes = allData.nodes.filter(isConcept).length;
  const snapshot = getSnapshot(sliderVal);
  const dates = [...allData.all_dates].sort();
  const currentDate = dates[Math.max(0, Math.min(dates.length - 1, Math.floor(sliderVal / 100 * (dates.length - 1))))];

  return (
    <div style={{
      display: "flex", flexDirection: "column", height: "100%",
      fontFamily: "var(--font-sans)", color: C.text,
    }}>
      {/* Graph area */}
      <div style={{ flex: 1, position: "relative" }}>
        <svg ref={svgRef} style={{ width: "100%", height: "100%", display: "block" }} />

        {/* Overlay stats */}
        <div style={{
          position: "absolute", top: 20, left: 20,
          padding: "10px 16px",
          background: "color-mix(in srgb, var(--sidebar) 85%, transparent)",
          border: `1px solid ${C.border}`,
          borderRadius: 3,
          animation: "tp-fade 0.3s ease",
        }}>
          <div style={{ color: C.goldMuted, fontSize: 10, letterSpacing: "0.12em", marginBottom: 4, textTransform: "uppercase" }}>
            Snapshot
          </div>
          {currentDate && (
            <div style={{ color: C.gold, fontSize: 14 }}>
              {new Date(currentDate).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}
            </div>
          )}
          <div style={{ color: C.textMuted, fontSize: 12, marginTop: 4 }}>
            {snapshot.nodes.filter(isConcept).length} of {totalNodes} concepts · {snapshot.edges.length} connections
          </div>
        </div>

        {picked && currentDate && (
          <PersonOnDate person={picked} date={currentDate.slice(0, 10)} onClose={() => setPicked(null)} onNavigate={onNavigate} />
        )}

        {/* Legend */}
        <div style={{
          position: "absolute", top: 20, right: 20,
          padding: "10px 14px",
          background: "color-mix(in srgb, var(--sidebar) 85%, transparent)",
          border: `1px solid ${C.border}`,
          borderRadius: 3,
        }}>
          {Object.entries(C.edgeTypes).map(([k, v]) => (
            <div key={k} style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4 }}>
              <div style={{ width: 20, height: 2, background: v, borderRadius: 1 }} />
              <span style={{ color: C.textMuted, fontSize: 10, textTransform: "capitalize" }}>
                {k.toLowerCase().replace(/_/g, " ")}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Scrubber bar */}
      <div style={{
        padding: "20px 32px 24px",
        background: C.surface,
        borderTop: `1px solid ${C.border}`,
      }}>
        {/* Timeline markers */}
        {allData?.all_dates && (
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
            {[0, 25, 50, 75, 100].map(pct => {
              const sorted = [...allData.all_dates].sort();
              const idx    = Math.floor(pct / 100 * (sorted.length - 1));
              const date   = sorted[Math.max(0, Math.min(idx, sorted.length - 1))];
              return (
                <div key={pct} style={{ color: C.textMuted, fontSize: 10 }}>
                  {date ? new Date(date).getFullYear() : ""}
                </div>
              );
            })}
          </div>
        )}

        {/* Slider */}
        <input
          type="range" min={0} max={100} value={sliderVal}
          onChange={e => { setSliderVal(+e.target.value); setPlaying(false); }}
          className="tp-scrubber"
          style={{
            width: "100%", marginBottom: 16,
            background: `linear-gradient(to right, color-mix(in srgb, var(--primary) 60%, transparent) ${sliderVal}%, color-mix(in srgb, var(--primary) 15%, transparent) ${sliderVal}%)`,
            cursor: "pointer",
          }}
        />

        {/* Controls */}
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <button onClick={() => setSliderVal(0)} title="Rewind" style={btnStyle}>⏮</button>
          <button onClick={() => setPlaying(p => !p)} title={playing ? "Pause" : "Play"} style={{
            ...btnStyle, background: playing ? "color-mix(in srgb, var(--primary) 15%, transparent)" : "color-mix(in srgb, var(--primary) 8%, transparent)",
            border: `1px solid ${playing ? "color-mix(in srgb, var(--primary) 40%, transparent)" : C.border}`,
            color: playing ? C.gold : C.goldMuted,
          }}>
            {playing ? "⏸" : "▶"}
          </button>
          <button onClick={() => setSliderVal(100)} title="Jump to now" style={btnStyle}>⏭</button>

          <div style={{ display: "flex", gap: 4, marginLeft: 8 }}>
            {[1, 2, 5].map(s => (
              <button key={s} onClick={() => setSpeed(s)} style={{
                padding: "5px 10px",
                background: speed === s ? "color-mix(in srgb, var(--primary) 12%, transparent)" : "none",
                border: `1px solid ${speed === s ? C.border : "transparent"}`,
                borderRadius: 3,
                color: speed === s ? C.gold : C.textMuted,
                fontSize: 11, cursor: "pointer",
                fontFamily: "inherit",
              }}>{s}×</button>
            ))}
          </div>

          <div style={{ flex: 1 }} />
          <div style={{ color: C.textMuted, fontSize: 12, fontStyle: "italic" }}>
            Drag the scrubber to travel through your intellectual history
          </div>
        </div>
      </div>
    </div>
  );
}

const btnStyle = {
  padding: "8px 14px", background: "none",
  border: `1px solid color-mix(in srgb, var(--primary) 20%, transparent)`,
  borderRadius: 3, color: "var(--muted-foreground)",
  fontSize: 14, cursor: "pointer", fontFamily: "var(--font-sans)",
  transition: "all 0.15s",
};

// ── Mock ───────────────────────────────────────────────────────────────────────
