import { Button } from "@/components/ui/button";
import { useState, useEffect } from "react";
import { authFetch } from "../auth/authService";
import { DashboardSkeleton, EmptyState, ErrorMessage } from "../components/ErrorBoundary";
import { useIsMobile } from "../hooks/useIsMobile";
import IdentityReview from "@/components/IdentityReview";
import AskAsMe from "@/components/AskAsMe";
import DateReminders from "@/components/DateReminders";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";

const C = {
  bg: "var(--background)",
  gold: "var(--primary)",
  goldFaint: "color-mix(in srgb, var(--primary) 12%, transparent)",
  goldMuted: "var(--muted-foreground)",
  text: "var(--foreground)",
  textMuted: "var(--muted-foreground)",
  border: "var(--border)",
  surface: "var(--card)",
};

const css = `
  @keyframes dash-fade { from { opacity:0; transform:translateY(12px); } to { opacity:1; transform:translateY(0); } }
  @keyframes dash-glow { 0%,100% { box-shadow: 0 0 0 color-mix(in srgb, var(--primary) 0%, transparent); } 50% { box-shadow: 0 0 24px color-mix(in srgb, var(--primary) 8%, transparent); } }
  .dash-card:hover { border-color: color-mix(in srgb, var(--primary) 35%, transparent) !important; background: var(--popover) !important; }
  .dash-entry:hover { background: color-mix(in srgb, var(--primary) 6%, transparent) !important; }

  .dash-card {
    border-radius: 10px !important;
    will-change: transform;
  }
  .dash-card:hover {
    transform: translateY(-2px);
    box-shadow: 0 12px 30px rgba(0,0,0,0.16);
  }
  .dash-section {
    border-radius: 10px !important;
    transition: border-color 180ms ease, background 180ms ease;
  }
  .dash-section:hover { border-color: color-mix(in srgb, var(--primary) 28%, transparent) !important; }
  .dash-section__header { min-height: 54px; gap: 12px; flex-wrap: wrap; }
  .dash-section__body { padding: 18px 20px !important; }
  .dash-main-grid { align-items: start; }
  .dash-question, .dash-entry, .dash-prompt { border-radius: 8px !important; }
  .dash-stats { align-items: stretch; }
  .dash-stats > * { min-width: 0; }
  @media (max-width: 980px) {
    .dash-main-grid { grid-template-columns: minmax(0, 1fr) !important; }
    .dash-stats { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
  }
  @media (max-width: 560px) {
    .dash-section__header { align-items: flex-start; padding: 13px 15px !important; }
    .dash-section__body { padding: 14px 15px !important; }
    .dash-card { padding: 17px 16px !important; }
  }
  @media (prefers-reduced-motion: reduce) {
    .dash-card, .dash-section { transition: none !important; animation: none !important; }
    .dash-card:hover { transform: none; }
  }
`;

function injectStyles() {
  if (typeof document !== "undefined" && !document.getElementById("dash-styles")) {
    const el = document.createElement("style");
    el.id = "dash-styles";
    el.textContent = css;
    document.head.appendChild(el);
  }
}

// ── Stat card ────────────────────────────────────────────────────────────────
function StatCard({ label, value, sub, icon, delay = 0 }) {
  return (
    <div className="dash-card" style={{
      padding: "20px 22px",
      background: C.surface,
      border: `1px solid ${C.border}`,
      borderRadius: 4,
      transition: "all 0.25s",
      animation: `dash-fade 0.5s ease ${delay}ms both`,
    }}>
      <div style={{ color: C.goldMuted, fontSize: 10, letterSpacing: "0.16em", marginBottom: 10, textTransform: "uppercase" }}>
        {icon} {label}
      </div>
      <div style={{ color: C.gold, fontSize: 32, fontFamily: "'EB Garamond', Georgia, serif", fontStyle: "italic", lineHeight: 1 }}>
        {value}
      </div>
      {sub && <div style={{ color: C.textMuted, fontSize: 12, marginTop: 6 }}>{sub}</div>}
    </div>
  );
}

// ── Open question card ───────────────────────────────────────────────────────
function QuestionCard({ question, entry_date, concept, onAnswer }) {
  return (
    <div className="dash-question" role="button" tabIndex={0} onClick={onAnswer}
      onKeyDown={e => e.key === "Enter" && onAnswer?.()} style={{
      cursor: "pointer",
      padding: "14px 16px",
      background: "color-mix(in srgb, var(--primary) 4%, transparent)",
      border: `1px solid ${C.border}`,
      borderLeft: `3px solid ${C.gold}`,
      borderRadius: 3,
      marginBottom: 10,
    }}>
      <div style={{ color: C.text, fontSize: 14, lineHeight: 1.6, marginBottom: 8, fontStyle: "italic" }}>
        "{question}"
      </div>
      <div style={{ color: C.goldMuted, fontSize: 11, letterSpacing: "0.1em" }}>
        {concept && <span style={{ marginRight: 12 }}>◎ {concept}</span>}
        {entry_date && <span>{new Date(entry_date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</span>}
      </div>
    </div>
  );
}

// ── Contradiction pill ───────────────────────────────────────────────────────
function ContraRow({ c1, c2, tension_score }) {
  const pct = Math.round((tension_score || 0.5) * 100);
  return (
    <div style={{
      display: "flex", alignItems: "center", gap: 10,
      padding: "10px 0",
      borderBottom: `1px solid ${C.border}`,
    }}>
      <div style={{ flex: 1 }}>
        <span style={{ color: C.gold, fontSize: 13 }}>{c1}</span>
        <span style={{ color: C.textMuted, fontSize: 11, margin: "0 8px" }}>⟷</span>
        <span style={{ color: C.gold, fontSize: 13 }}>{c2}</span>
      </div>
      <div style={{
        width: 80, height: 4,
        background: "color-mix(in srgb, var(--primary) 15%, transparent)", borderRadius: 2, overflow: "hidden",
      }}>
        <div style={{
          height: "100%", width: `${pct}%`,
          background: pct > 70 ? "var(--destructive)" : pct > 40 ? "var(--primary)" : "var(--success)",
          borderRadius: 2, transition: "width 0.8s ease",
        }} />
      </div>
      <div style={{ color: C.textMuted, fontSize: 11, width: 28, textAlign: "right" }}>{pct}%</div>
    </div>
  );
}

// ── Concept drift pill ───────────────────────────────────────────────────────
function DriftPill({ label, stability }) {
  const stable = (stability ?? 1) > 0.7;
  return (
    <div style={{
      display: "inline-flex", alignItems: "center", gap: 6,
      padding: "5px 12px",
      background: stable ? "color-mix(in srgb, var(--success) 8%, transparent)" : "color-mix(in srgb, var(--primary) 10%, transparent)",
      border: `1px solid ${stable ? "color-mix(in srgb, var(--success) 25%, transparent)" : "color-mix(in srgb, var(--primary) 30%, transparent)"}`,
      borderRadius: 12, fontSize: 12,
      color: stable ? "var(--success)" : C.gold,
      marginRight: 6, marginBottom: 6,
    }}>
      <span style={{ fontSize: 8 }}>{stable ? "●" : "◉"}</span>
      {label}
    </div>
  );
}

// ── Dashboard ─────────────────────────────────────────────────────────────────
export default function Dashboard({ onNavigate, user }) {
  injectStyles();
  const isMobile = useIsMobile();
  const [data,    setData]    = useState(null);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState(null);

  async function load() {
    setLoading(true); setError(null);
    try {
      const res = await authFetch(`${API}/dashboard`);
      if (!res.ok) throw new Error("Failed to load dashboard");
      const d = await res.json();
      setData(d);
    } catch (e) {
      setError(e.message);
      setData(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  if (loading) return <DashboardSkeleton />;

  // Real data only: a failed load is stated plainly, never replaced with sample numbers.
  if (error || !data) {
    return (
      <div className="flex h-full min-h-[60vh] flex-col items-center justify-center gap-3 p-8 text-center">
        <div className="font-editorial text-xl italic text-primary">Couldn't load your home screen</div>
        <p className="max-w-sm text-sm text-muted-foreground">Something went wrong reaching the server. Your entries are safe.</p>
        <Button type="button" variant="outline" onClick={load}>Try again</Button>
      </div>
    );
  }

  const d = data;

  // Greeting
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const name = user?.display_name?.split(" ")[0] || "friend";

  return (
    <div className="dashboard-page" style={{
      width: "100%",
      margin: "0 auto",
      padding: isMobile ? "20px 16px" : "32px 40px",
      fontFamily: "var(--font-sans)",
      color: C.text,
      maxWidth: 1100,
    }}>
      {/* Header */}
      <div style={{ marginBottom: 36, animation: "dash-fade 0.4s ease" }}>
        <div style={{ color: C.goldMuted, fontSize: 12, letterSpacing: "0.16em", marginBottom: 6, textTransform: "uppercase" }}>
          {new Date().toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
        </div>
        <div style={{ fontSize: 28, fontStyle: "italic", color: C.gold }}>
          {greeting}, {name}.
        </div>
        {d.last_entry_ago != null && (
          <div style={{ color: C.textMuted, fontSize: 14, marginTop: 4 }}>
            {d.last_entry_ago === 0
              ? "You wrote today. Your graph is current."
              : `You last wrote ${d.last_entry_ago} day${d.last_entry_ago > 1 ? "s" : ""} ago.`}
          </div>
        )}
      </div>

      {/* Stats row */}
      <div className="dash-stats" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 14, marginBottom: 32 }}>
        <StatCard label="Entries"        value={d.stats.entries}      sub="total written"       icon="✦" delay={0}   />
        <StatCard label="Concepts"       value={d.stats.concepts}     sub="mapped in your graph" icon="◎" delay={60}  />
        <StatCard label="Contradictions" value={d.stats.contradictions} sub={`${d.stats.resolved} resolved`} icon="⟷" delay={120} />
        <StatCard label="Influences"     value={d.stats.influences}   sub="people & sources"    icon="→" delay={180} />
      </div>

      <DateReminders soonOnly />
      <IdentityReview onNavigate={onNavigate} />
      <AskAsMe onNavigate={onNavigate} />

      {/* Main grid */}
      <div className="dash-main-grid" style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "minmax(0, 1fr) 360px", gap: 20 }}>

        {/* Left column */}
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>

          {/* Latest entry */}
          <Section title="Most recent entry" action="All entries →" onAction={() => onNavigate?.("journal")}>
            {d.latest_entry ? (
              <div className="dash-entry" role="button" tabIndex={0}
                onClick={() => onNavigate?.("journal", { entryId: d.latest_entry.id })}
                onKeyDown={e => e.key === "Enter" && onNavigate?.("journal", { entryId: d.latest_entry.id })}
                style={{
                cursor: "pointer",
                padding: "16px 18px",
                background: C.goldFaint,
                border: `1px solid ${C.border}`,
                borderRadius: 3,
                animation: "dash-fade 0.5s ease 0.2s both",
              }}>
                <div style={{ color: C.textMuted, fontSize: 11, letterSpacing: "0.1em", marginBottom: 10 }}>
                  {new Date(d.latest_entry.created_at).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
                  {" · "}
                  <span style={{ fontStyle: "italic" }}>{d.latest_entry.emotional_tone}</span>
                </div>
                <div style={{ color: C.text, fontSize: 15, lineHeight: 1.7, fontStyle: "italic" }}>
                  "{d.latest_entry.excerpt}"
                </div>
                <div style={{ display: "flex", gap: 6, marginTop: 12, flexWrap: "wrap" }}>
                  {d.latest_entry.concepts?.map(c => (
                    <span key={c} style={{
                      padding: "3px 10px",
                      background: "color-mix(in srgb, var(--primary) 10%, transparent)",
                      border: `1px solid ${C.border}`,
                      borderRadius: 10, fontSize: 11, color: C.gold,
                    }}>{c}</span>
                  ))}
                </div>
              </div>
            ) : (
              <EmptyState icon="✦" title="No entries yet"
                subtitle="Write your first journal entry to begin your thought biography."
                action="Write now" onAction={() => onNavigate?.("journal")} />
            )}
          </Section>

          {/* Open questions */}
          <Section title="Open questions" sub={`${d.open_questions?.length || 0} unresolved`} action="Write →" onAction={() => onNavigate?.("journal", { prompt: d.open_questions?.[0]?.question })}>
            {d.open_questions?.length > 0
              ? d.open_questions.slice(0, 3).map((q, i) => (
                  <QuestionCard key={i} {...q} onAnswer={() => onNavigate?.("journal", { prompt: q.question })} />
                ))
              : <EmptyState icon="?" title="No open questions" subtitle="Questions surface as your writing reveals unresolved tensions." />
            }
          </Section>
        </div>

        {/* Right column */}
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>

          {/* Contradiction tensions */}
          <Section title="Active contradictions" action="Full view →" onAction={() => onNavigate?.("contradictions")}>
            {d.contradictions?.length > 0
              ? d.contradictions.slice(0, 4).map((c, i) => <ContraRow key={i} {...c} />)
              : <EmptyState icon="⟷" title="No contradictions" subtitle="Tensions will surface as your graph grows." />
            }
          </Section>

          {/* Shifting concepts */}
          <Section title="Concepts in flux" sub="definition shifting recently">
            <div style={{ display: "flex", flexWrap: "wrap", paddingTop: 4 }}>
              {d.shifting_concepts?.length > 0
                ? d.shifting_concepts.map((c, i) => <DriftPill key={i} label={c.label} stability={c.stability} />)
                : <div style={{ color: C.textMuted, fontSize: 13 }}>All concepts are stable.</div>
              }
            </div>
          </Section>

          {/* Prompt of the day */}
          {d.daily_prompt && (
            <Section title="Today's reflection">
              <div className="dash-prompt" style={{
                padding: "14px 16px",
                background: "color-mix(in srgb, var(--primary) 5%, transparent)",
                border: `1px solid ${C.border}`,
                borderLeft: `3px solid color-mix(in srgb, var(--primary) 60%, transparent)`,
                borderRadius: 3,
                color: C.text, fontSize: 14, lineHeight: 1.7, fontStyle: "italic",
              }}>
                {d.daily_prompt}
              </div>
              <button onClick={() => onNavigate?.("journal")} style={{
                marginTop: 10, padding: "8px 16px",
                background: "none",
                border: `1px solid ${C.border}`,
                borderRadius: 3,
                color: C.gold, fontSize: 12, letterSpacing: "0.1em",
                cursor: "pointer",
                fontFamily: "var(--font-sans)",
              }}>
                Write on this →
              </button>
            </Section>
          )}
        </div>
      </div>
    </div>
  );
}

function Section({ title, sub, action, onAction, children }) {
  return (
    <div className="dash-section" style={{
      background: C.surface,
      border: `1px solid ${C.border}`,
      borderRadius: 4,
      overflow: "hidden",
    }}>
      <div className="dash-section__header" style={{
        padding: "14px 18px",
        borderBottom: `1px solid ${C.border}`,
        display: "flex", alignItems: "center", justifyContent: "space-between",
      }}>
        <div>
          <span style={{ color: C.gold, fontSize: 13, letterSpacing: "0.06em" }}>{title}</span>
          {sub && <span style={{ color: C.textMuted, fontSize: 11, marginLeft: 10 }}>{sub}</span>}
        </div>
        {action && (
          <button onClick={onAction} style={{
            background: "none", border: "none",
            color: C.goldMuted, fontSize: 11, letterSpacing: "0.1em",
            cursor: "pointer", fontFamily: "inherit",
          }}>{action}</button>
        )}
      </div>
      <div className="dash-section__body" style={{ padding: "16px 18px" }}>{children}</div>
    </div>
  );
}
