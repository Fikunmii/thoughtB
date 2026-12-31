import { useCallback, useEffect, useRef, useState } from "react";
import { select } from "d3-selection";
import { zoom } from "d3-zoom";
import { hierarchy, tree } from "d3-hierarchy";
import { linkRadial } from "d3-shape";
import { authFetch } from "../auth/authService";
import { GraphSkeleton, EmptyState } from "../components/ErrorBoundary";
import DataState from "../components/DataState";
import { useIsMobile } from "../hooks/useIsMobile";

import PersonMatch from "@/components/PersonMatch";
const API = import.meta.env.VITE_API_URL || "http://localhost:8000";

const C = {
  gold: "var(--primary)",
  goldFaint: "color-mix(in srgb, var(--primary) 10%, transparent)",
  goldMuted: "var(--muted-foreground)",
  text: "var(--foreground)",
  textMuted: "var(--muted-foreground)",
  border: "var(--border)",
  surface: "var(--card)",
  typeColors: {
    author:     "var(--primary)",
    book:       "var(--info)",
    mentor:     "var(--chart-5)",
    peer:       "var(--success)",
    historical: "color-mix(in srgb, var(--info) 55%, var(--destructive))",
    article:    "var(--warning)",
    podcast:    "var(--chart-4)",
    conversation: "var(--chart-3)",
  },
};

const css = `
  @keyframes inf-fade { from { opacity:0 } to { opacity:1 } }
  .inf-node { cursor: pointer; transition: opacity 0.2s; }
  .inf-node:hover circle { filter: brightness(1.4); }
  .inf-link { transition: opacity 0.2s; }
`;

export default function InfluenceTrees({ onNavigate }) {
  const isMobile = useIsMobile();
  const svgRef  = useRef(null);
  const [data,    setData]    = useState(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [sortBy, setSortBy]   = useState("impact"); // impact | recency | depth
  const [loadError, setLoadError] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      const res = await authFetch(`${API}/influence-trees`);
      if (!res.ok) throw new Error();
      setData(await res.json());
    } catch {
      setData(null);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const retry = () => { setLoading(true); setLoadError(false); fetchData(); };

  useEffect(() => {
    if (!data?.influences?.length || !svgRef.current) return;

    const el = svgRef.current;
    select(el).selectAll("*").remove();

    const W = el.clientWidth  || 900;
    const H = el.clientHeight || 600;
    const cx = W / 2, cy = H / 2;

    // Build hierarchy: root → influence → catalyzed concepts
    const sorted = [...data.influences].sort((a, b) => {
      if (sortBy === "impact")  return b.impact_score - a.impact_score;
      if (sortBy === "recency") return new Date(b.first_mentioned) - new Date(a.first_mentioned);
      return b.concepts.length - a.concepts.length;
    });

    const hierarchyData = {
      id: "root", label: "You", type: "root",
      children: sorted.map(inf => ({
        ...inf,
        children: inf.concepts.map(c => ({ id: c.id, label: c.label, type: "concept", weight: c.weight })),
      })),
    };

    const root = hierarchy(hierarchyData);
    const radius = Math.min(W, H) / 2 - 80;

    const treeLayout = tree()
      .size([2 * Math.PI, radius])
      .separation((a, b) => (a.parent === b.parent ? 1 : 2) / a.depth);

    treeLayout(root);

    const svg = select(el)
      .attr("width", W).attr("height", H)
      .append("g")
      .attr("transform", `translate(${cx},${cy})`);

    // ── Inject styles
    const defs = svg.append("defs");
    defs.append("style").text(css);

    // ── Zoom
    select(el).call(
      zoom().scaleExtent([0.3, 3]).on("zoom", e => svg.attr("transform", `translate(${cx + e.transform.x}, ${cy + e.transform.y}) scale(${e.transform.k})`))
    );

    // ── Links
    svg.append("g").attr("class", "links")
      .selectAll("path")
      .data(root.links())
      .join("path")
      .attr("class", "inf-link")
      .attr("d", linkRadial().angle(d => d.x).radius(d => d.y))
      .style("fill", "none")
      .style("stroke", d => {
        if (d.target.data.type === "concept") return "color-mix(in srgb, var(--primary) 20%, transparent)";
        return "color-mix(in srgb, var(--primary) 35%, transparent)";
      })
      .attr("stroke-width", d => d.target.data.type === "concept" ? 1 : 1.5)
      .attr("stroke-dasharray", d => d.target.data.type === "concept" ? "3,3" : "none");

    // ── Nodes
    const node = svg.append("g").attr("class", "nodes")
      .selectAll("g")
      .data(root.descendants())
      .join("g")
      .attr("class", "inf-node")
      .attr("transform", d => {
        if (d.depth === 0) return "";
        return `rotate(${(d.x * 180 / Math.PI - 90)}) translate(${d.y},0)`;
      })
      .on("click", (event, d) => {
        event.stopPropagation();
        if (d.depth === 0) return;
        setSelected(d.data);
      });

    // Root node
    node.filter(d => d.depth === 0)
      .append("circle")
      .attr("r", 20)
      .style("fill", "color-mix(in srgb, var(--primary) 20%, transparent)")
      .style("stroke", C.gold)
      .attr("stroke-width", 2);

    node.filter(d => d.depth === 0)
      .append("text")
      .attr("text-anchor", "middle")
      .attr("dy", "0.35em")
      .style("fill", C.gold)
      .attr("font-size", 11)
      .attr("font-family", "var(--font-sans)")
      .text("You");

    // Influence nodes (depth 1)
    const infNode = node.filter(d => d.depth === 1);

    infNode.append("circle")
      .attr("r", d => 6 + Math.min(d.data.impact_score * 14, 16))
      .style("fill", d => `color-mix(in srgb, ${C.typeColors[d.data.type] || C.gold} 20%, transparent)`)
      .style("stroke", d => C.typeColors[d.data.type] || C.gold)
      .attr("stroke-width", 1.5);

    infNode.append("text")
      .attr("dy", "0.35em")
      .attr("x", d => d.x < Math.PI ? 12 + Math.min(d.data.impact_score * 14, 16) : -(12 + Math.min(d.data.impact_score * 14, 16)))
      .attr("text-anchor", d => d.x < Math.PI ? "start" : "end")
      .style("fill", d => C.typeColors[d.data.type] || C.gold)
      .attr("font-size", 12)
      .attr("font-family", "var(--font-sans)")
      .attr("transform", d => d.x >= Math.PI ? "rotate(180)" : "")
      .text(d => d.data.name || d.data.title);

    // Concept nodes (depth 2)
    const conceptNode = node.filter(d => d.depth === 2);

    conceptNode.append("circle")
      .attr("r", 4)
      .style("fill", "color-mix(in srgb, var(--primary) 40%, transparent)")
      .style("stroke", "color-mix(in srgb, var(--primary) 70%, transparent)")
      .attr("stroke-width", 1);

    conceptNode.append("text")
      .attr("dy", "0.35em")
      .attr("x", d => d.x < Math.PI ? 8 : -8)
      .attr("text-anchor", d => d.x < Math.PI ? "start" : "end")
      .style("fill", C.textMuted)
      .attr("font-size", 10)
      .attr("font-family", "var(--font-sans)")
      .attr("transform", d => d.x >= Math.PI ? "rotate(180)" : "")
      .text(d => d.data.label);

  }, [data, sortBy]);

  if (loading) return <GraphSkeleton />;

  if (loadError) {
    return <DataState title="Couldn't load your influences" onRetry={retry}>Something went wrong reaching the server. Your entries are safe.</DataState>;
  }
  if (!data?.influences?.length) {
    return <DataState title="No influences yet">People and books you mention in your entries appear here, with the ideas they led you to.</DataState>;
  }

  return (
    <div style={{
      display: "flex", flexDirection: isMobile ? "column" : "row", height: "100%",
      overflowY: isMobile ? "auto" : "visible",
      fontFamily: "var(--font-sans)",
      color: C.text, position: "relative",
    }}>
      {/* Controls */}
      <div style={{
        width: isMobile ? "100%" : 220, flexShrink: 0,
        maxHeight: isMobile ? "40vh" : "none", overflowY: isMobile ? "auto" : "visible",
        padding: isMobile ? "16px 16px" : "24px 20px",
        borderRight: isMobile ? "none" : `1px solid ${C.border}`,
        borderBottom: isMobile ? `1px solid ${C.border}` : "none",
        display: "flex", flexDirection: "column", gap: 20,
        background: C.surface,
      }}>
        <div>
          <div style={{ color: C.gold, fontSize: 16, fontStyle: "italic", marginBottom: 4 }}>
            Influence Trees
          </div>
          <div style={{ color: C.textMuted, fontSize: 12, lineHeight: 1.6 }}>
            Which people, books, and sources planted the ideas that grew into your core beliefs?
          </div>
        </div>

        <div>
          <div style={{ color: C.goldMuted, fontSize: 10, letterSpacing: "0.14em", marginBottom: 8, textTransform: "uppercase" }}>Sort by</div>
          {[["impact", "Impact"], ["depth", "Concept depth"], ["recency", "Most recent"]].map(([k, l]) => (
            <button key={k} onClick={() => setSortBy(k)} style={{
              display: "block", width: "100%",
              padding: "8px 12px", marginBottom: 4,
              background: sortBy === k ? C.goldFaint : "none",
              border: `1px solid ${sortBy === k ? "color-mix(in srgb, var(--primary) 40%, transparent)" : "transparent"}`,
              borderRadius: 3,
              color: sortBy === k ? C.gold : C.textMuted,
              fontSize: 12, textAlign: "left",
              cursor: "pointer", fontFamily: "inherit",
              transition: "all 0.15s",
            }}>{l}</button>
          ))}
        </div>

        {/* Legend */}
        <div>
          <div style={{ color: C.goldMuted, fontSize: 10, letterSpacing: "0.14em", marginBottom: 10, textTransform: "uppercase" }}>Type</div>
          {Object.entries(C.typeColors).map(([type, color]) => (
            <div key={type} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
              <div style={{ width: 10, height: 10, borderRadius: "50%", background: `color-mix(in srgb, ${color} 40%, transparent)`, border: `1.5px solid ${color}` }} />
              <span style={{ color: C.textMuted, fontSize: 11, textTransform: "capitalize" }}>{type}</span>
            </div>
          ))}
        </div>

        {data && (
          <div style={{
            padding: "12px 14px",
            background: "color-mix(in srgb, var(--primary) 4%, transparent)",
            border: `1px solid ${C.border}`,
            borderRadius: 3,
          }}>
            <div style={{ color: C.gold, fontSize: 22, fontStyle: "italic" }}>{data.influences?.length}</div>
            <div style={{ color: C.textMuted, fontSize: 11, marginTop: 2 }}>Total influences</div>
            <div style={{ color: C.gold, fontSize: 22, fontStyle: "italic", marginTop: 10 }}>
              {data.influences?.reduce((s, i) => s + i.concepts.length, 0)}
            </div>
            <div style={{ color: C.textMuted, fontSize: 11, marginTop: 2 }}>Concepts catalyzed</div>
          </div>
        )}
      </div>

      {/* Graph */}
      <div style={{ flex: 1, position: "relative" }}>
        <svg ref={svgRef} style={{ width: "100%", height: "100%", display: "block" }} />

        {(!data?.influences?.length) && (
          <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <EmptyState icon="→"
              title="No influences mapped yet"
              subtitle="Mention books, people, and sources in your entries. They'll appear here as your graph grows." />
          </div>
        )}
      </div>

      {/* Detail panel */}
      {selected && (
        <div style={{
          position: "absolute", right: isMobile ? 10 : 20, left: isMobile ? 10 : "auto", top: isMobile ? 10 : 20,
          width: isMobile ? "auto" : 300, maxWidth: "min(300px, calc(100vw - 20px))",
          padding: isMobile ? 16 : 22,
          background: "color-mix(in srgb, var(--sidebar) 97%, transparent)",
          border: `1px solid ${C.border}`,
          borderRadius: 4,
          animation: "inf-fade 0.25s ease",
          boxShadow: "0 8px 32px rgba(0,0,0,0.5)",
        }}>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 16 }}>
            <div>
              <div style={{ color: C.gold, fontSize: 16 }}>{selected.name || selected.label}</div>
              {selected.type && (
                <div style={{ color: C.typeColors[selected.type] || C.goldMuted, fontSize: 11, textTransform: "capitalize", marginTop: 2 }}>
                  {selected.type}
                </div>
              )}
            </div>
            <button onClick={() => setSelected(null)} style={{ background: "none", border: "none", color: C.goldMuted, cursor: "pointer", fontSize: 18 }}>×</button>
          </div>

          {selected.impact_score != null && (
            <div style={{ marginBottom: 14 }}>
              <div style={{ color: C.goldMuted, fontSize: 10, letterSpacing: "0.12em", marginBottom: 6, textTransform: "uppercase" }}>Impact score</div>
              <div style={{ width: "100%", height: 4, background: "color-mix(in srgb, var(--primary) 12%, transparent)", borderRadius: 2 }}>
                <div style={{ height: "100%", width: `${selected.impact_score * 100}%`, background: C.gold, borderRadius: 2 }} />
              </div>
              <div style={{ color: C.textMuted, fontSize: 11, marginTop: 4 }}>{Math.round(selected.impact_score * 100)}% influence weight</div>
            </div>
          )}

          {selected.concepts?.length > 0 && (
            <div style={{ marginBottom: 14 }}>
              <div style={{ color: C.goldMuted, fontSize: 10, letterSpacing: "0.12em", marginBottom: 8, textTransform: "uppercase" }}>
                Catalyzed {selected.concepts.length} concept{selected.concepts.length !== 1 ? "s" : ""}
              </div>
              {selected.concepts.map(c => (
                <div key={c.id || c.label} style={{
                  padding: "6px 10px", marginBottom: 4,
                  background: "color-mix(in srgb, var(--primary) 6%, transparent)",
                  border: `1px solid ${C.border}`,
                  borderRadius: 3,
                  color: C.text, fontSize: 12,
                }}>{c.label}</div>
              ))}
            </div>
          )}

          {selected.type === "Person" && (
            <div style={{ marginBottom: 10 }}>
              <PersonMatch text={selected.name} fields={["shaped"]} onNavigate={onNavigate} />
            </div>
          )}

          {selected.first_mentioned && (
            <div style={{ color: C.textMuted, fontSize: 11 }}>
              First mentioned {new Date(selected.first_mentioned).toLocaleDateString("en-US", { month: "long", year: "numeric" })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
