import { useState, useRef, useCallback } from "react";
import { Search as SearchIcon, CalendarDays, Sparkles, Lightbulb, FileText } from "lucide-react";
import { authFetch } from "../auth/authService";
import { SearchSkeleton, EmptyState } from "../components/ErrorBoundary";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../components/ui/dialog";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";

const C = {
  gold: "#c8a96e",
  goldFaint: "rgba(200,169,110,0.1)",
  goldMuted: "rgba(200,169,110,0.5)",
  text: "#e8dcc8",
  textMuted: "rgba(232,220,200,0.5)",
  border: "rgba(180,140,80,0.18)",
  surface: "rgba(22,20,15,0.98)",
};

const css = `
  @keyframes s-fade { from { opacity:0; transform:translateY(6px); } to { opacity:1; transform:translateY(0); } }
  .s-result:hover { background: rgba(180,140,80,0.06) !important; border-color: rgba(200,169,110,0.34) !important; }
  .s-result:focus-visible { outline: 2px solid rgba(200,169,110,0.65); outline-offset: 2px; }
  mark { background: rgba(200,169,110,0.2); color: #e8dcc8; border-radius: 2px; padding: 0 2px; }
  @media (prefers-reduced-motion: reduce) {
    .s-result { animation: none !important; transition: none !important; }
  }
`;

function inject() {
  if (!document.getElementById("search-styles")) {
    const el = document.createElement("style");
    el.id = "search-styles";
    el.textContent = css;
    document.head.appendChild(el);
  }
}

// Highlight matching text without interpreting the query as a regular expression.
function Highlight({ text, query }) {
  if (!query || !text) return <span>{text}</span>;
  const lowerText = text.toLowerCase();
  const lowerQuery = query.toLowerCase();
  const parts = [];
  let cursor = 0;
  let match = lowerText.indexOf(lowerQuery, cursor);

  while (match !== -1) {
    if (match > cursor) parts.push({ value: text.slice(cursor, match), highlighted: false });
    parts.push({ value: text.slice(match, match + query.length), highlighted: true });
    cursor = match + query.length;
    match = lowerText.indexOf(lowerQuery, cursor);
  }

  if (cursor < text.length) parts.push({ value: text.slice(cursor), highlighted: false });

  return (
    <span>
      {parts.map((part, index) =>
        part.highlighted
          ? <mark key={index}>{part.value}</mark>
          : <span key={index}>{part.value}</span>
      )}
          : <span key={index}>{part}</span>
      )}
    </span>
  );
}

function ResultCard({ entry, query, mode, onClick }) {
  const date = new Date(entry.created_at).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  return (
    <button
      type="button"
      className="s-result mb-3 flex w-full flex-col rounded-lg border p-4 text-left transition-colors duration-200 sm:p-5"
      style={{ background: C.surface, borderColor: C.border, color: C.text, animation: "s-fade 0.3s ease" }}
      onClick={() => onClick?.(entry)}
      aria-label={`Open journal entry from ${date}`}
    >
      <span className="mb-3 flex w-full flex-wrap items-center justify-between gap-2">
        <span className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs" style={{ color: C.goldMuted }}>
            <CalendarDays size={13} aria-hidden="true" />
            {date}
          </span>
          {entry.emotional_tone && (
            <span
              className="rounded-full border px-2 py-0.5 text-[11px] italic"
              style={{ background: "rgba(180,140,80,0.08)", borderColor: C.border, color: C.goldMuted }}
            >
              {entry.emotional_tone}
            </span>
          )}
        </span>
        {mode === "semantic" && entry.similarity_score != null && (
          <span className="text-xs tabular-nums" style={{ color: C.goldMuted }}>
            {Math.round(entry.similarity_score * 100)}% match
          </span>
        )}
      </span>

      <span className="mb-4 block text-sm leading-7" style={{ color: C.text }}>
        {mode === "fulltext"
          ? <Highlight text={entry.excerpt || entry.content_preview} query={query} />
          : <span className="italic">"{entry.excerpt || entry.content_preview}"</span>}
      </span>

      {entry.concepts?.length > 0 && (
        <span className="flex flex-wrap gap-1.5">
          {entry.concepts.map(concept => (
            <span
              key={concept}
              className="rounded-full border px-2.5 py-1 text-[11px]"
              style={{ background: C.goldFaint, borderColor: C.border, color: C.gold }}
            >
              {mode === "concept" ? <strong>{concept}</strong> : concept}
            </span>
          ))}
        </span>
      )}
    </button>
  );
}

const SEARCH_MODES = [
  { id: "fulltext", label: "Keyword", description: "Exact words", icon: FileText },
  { id: "semantic", label: "Semantic", description: "By meaning", icon: Sparkles },
  { id: "concept", label: "Concept", description: "By idea", icon: Lightbulb },
];

export default function Search() {
  inject();

  const [query, setQuery] = useState("");
  const [mode, setMode] = useState("fulltext");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [selected, setSelected] = useState(null);
  const debounceRef = useRef(null);

  const search = useCallback(async (q, m) => {
    if (!q.trim()) {
      setResults([]);
      setSearched(false);
      return;
    }

    setLoading(true);
    setSearched(true);

    try {
      const res = await authFetch(`${API}/search?q=${encodeURIComponent(q)}&mode=${m}`);
      if (!res.ok) throw new Error();
      const data = await res.json();
      setResults(data.results || []);
    } catch {
      // Preserve the existing development fallback when the API is unavailable.
      setResults(mockSearch(q, m));
    } finally {
      setLoading(false);
    }
  }, []);

  function handleInput(value) {
    setQuery(value);
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => search(value, mode), 350);
  }

  function handleModeChange(nextMode) {
    setMode(nextMode);
    if (query.trim()) search(query, nextMode);
  }

  const selectedDate = selected?.created_at
    ? new Date(selected.created_at).toLocaleDateString("en-US", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : null;

  return (
    <div
      className="dark flex h-full min-h-0 flex-col overflow-hidden"
      style={{ fontFamily: "'EB Garamond', Georgia, serif", color: C.text }}
    >
      <header
        className="relative z-10 shrink-0 border-b px-4 pt-5 sm:px-8 sm:pt-6"
        style={{ borderColor: C.border, background: "rgba(15,14,11,0.92)" }}
      >
        <div className="mb-4 flex items-center gap-3">
          <div
            className="flex size-9 shrink-0 items-center justify-center rounded-lg border"
            style={{ borderColor: C.border, background: C.goldFaint, color: C.gold }}
          >
            <SearchIcon size={17} aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg leading-tight sm:text-xl" style={{ color: C.gold }}>Search your record</h1>
            <p className="mt-0.5 text-xs sm:text-sm" style={{ color: C.textMuted }}>
              Explore your writing by words, meaning, or concept.
            </p>
          </div>
        </div>

        <div className="relative mb-4">
          <SearchIcon
            size={17}
            className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2"
            style={{ color: C.goldMuted }}
            aria-hidden="true"
          />
          <Input
            type="search"
            value={query}
            onChange={event => handleInput(event.target.value)}
            placeholder={
              mode === "fulltext" ? "Search your entries by keyword..." :
              mode === "semantic" ? "Describe an idea you wrote about..." :
              "Search entries by concept..."
            }
            aria-label="Search journal entries"
            className="h-12 rounded-lg pl-11 pr-4 text-base"
            style={{
              borderColor: C.border,
              background: "rgba(255,255,255,0.035)",
              color: C.text,
              fontFamily: "'EB Garamond', Georgia, serif",
            }}
          />
        </div>

        <nav className="-mb-px flex gap-1 overflow-x-auto" aria-label="Search mode">
          {SEARCH_MODES.map(tab => {
            const Icon = tab.icon;
            const active = mode === tab.id;
            return (
              <Button
                key={tab.id}
                type="button"
                variant="ghost"
                size="lg"
                aria-pressed={active}
                onClick={() => handleModeChange(tab.id)}
                className="h-auto min-h-11 shrink-0 rounded-none border-b-2 px-3 py-2.5 hover:bg-transparent sm:px-5"
                style={{
                  borderBottomColor: active ? C.gold : "transparent",
                  color: active ? C.gold : C.goldMuted,
                  borderRadius: 0,
                }}
              >
                <Icon size={14} aria-hidden="true" />
                <span className="text-xs font-medium uppercase tracking-[0.12em]">{tab.label}</span>
                <span className="hidden text-[11px] normal-case tracking-normal opacity-65 sm:inline">{tab.description}</span>
              </Button>
            );
          })}
        </nav>
      </header>

      <main className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-8 sm:py-6">
        {loading ? (
          <SearchSkeleton />
        ) : !searched ? (
          <EmptyState
            icon="⌕"
            title="Search your inner record"
            subtitle="Find entries by keyword, meaning, or concept. Your full corpus is indexed."
          />
        ) : results.length === 0 ? (
          <EmptyState
            icon="◌"
            title="No results found"
            subtitle={`No entries match "${query}" in ${mode} mode. Try different words or switch modes.`}
          />
        ) : (
          <section aria-live="polite" aria-busy={loading}>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs tracking-wide" style={{ color: C.goldMuted }}>
                {results.length} result{results.length !== 1 ? "s" : ""} for "{query}"
              </p>
              <span className="text-[11px] capitalize" style={{ color: C.textMuted }}>{mode} search</span>
            </div>
            {results.map((entry, index) => (
              <ResultCard
                key={entry.id || index}
                entry={entry}
                query={query}
                mode={mode}
                onClick={setSelected}
              />
            ))}
          </section>
        )}
      </main>

      <Dialog open={!!selected} onOpenChange={open => { if (!open) setSelected(null); }}>
        <DialogContent
          className="dark fixed inset-y-0 right-0 left-auto top-0 h-full w-full max-w-[min(480px,100vw)] translate-x-0 translate-y-0 gap-0 rounded-none border-l p-0 text-[#e8dcc8] sm:max-w-[480px]"
          style={{ borderColor: C.border, background: "rgba(12,11,9,0.99)", fontFamily: "'EB Garamond', Georgia, serif" }}
        >
          {selected && (
            <div className="h-full overflow-y-auto px-5 py-7 sm:px-8 sm:py-9">
              <DialogHeader className="mb-7 border-b pb-5" style={{ borderColor: C.border }}>
                <p className="mb-2 flex items-center gap-2 text-xs" style={{ color: C.goldMuted }}>
                  <CalendarDays size={13} aria-hidden="true" />
                  {selectedDate}
                </p>
                <DialogTitle className="text-lg font-normal" style={{ color: C.gold }}>
                  Journal entry
                </DialogTitle>
                <DialogDescription className="text-sm" style={{ color: C.textMuted }}>
                  Full entry and its associated concepts.
                </DialogDescription>
              </DialogHeader>

              <div className="whitespace-pre-wrap text-base italic leading-8" style={{ color: C.text }}>
                "{selected.content || selected.excerpt}"
              </div>

              {selected.concepts?.length > 0 && (
                <section className="mt-8">
                  <h2 className="mb-3 text-xs uppercase tracking-[0.14em]" style={{ color: C.goldMuted }}>
                    Concepts
                  </h2>
                  <div className="flex flex-wrap gap-2">
                    {selected.concepts.map(concept => (
                      <span
                        key={concept}
                        className="rounded-full border px-3 py-1.5 text-xs"
                        style={{ background: C.goldFaint, borderColor: C.border, color: C.gold }}
                      >
                        {concept}
                      </span>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

// Development fallback — retained from the existing Search experience.
function mockSearch(q, mode) {
  const entries = [
    { id: "1", created_at: "2024-03-15", emotional_tone: "searching", concepts: ["Freedom", "Belonging"], excerpt: "I keep wondering if freedom is something you move toward or away from. The word carries so much weight when I write it now." },
    { id: "2", created_at: "2024-01-22", emotional_tone: "resolved", concepts: ["Ambition", "Success"], excerpt: "Success used to mean being seen. Now I'm not sure it means anything I can point to." },
    { id: "3", created_at: "2023-11-08", emotional_tone: "ambivalent", concepts: ["Solitude", "Connection"], excerpt: "There is a loneliness that comes from choosing to be alone, and a different loneliness that arrives uninvited. I mix them up constantly." },
    { id: "4", created_at: "2023-07-14", emotional_tone: "certain", concepts: ["Discipline", "Care"], excerpt: "The most loving thing I can do for myself is show up even when I don't feel like it. I understand this abstractly and resist it practically." },
  ];

  const matches = entries.filter(entry =>
    entry.excerpt.toLowerCase().includes(q.toLowerCase()) ||
    entry.concepts.some(concept => concept.toLowerCase().includes(q.toLowerCase()))
  );

  return matches.length > 0 ? matches : entries;
}
