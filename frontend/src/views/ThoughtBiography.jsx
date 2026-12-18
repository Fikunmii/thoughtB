import { useState, useEffect, useRef, useCallback } from "react";
import { authFetch } from "../auth/authService";
import { useIsMobile } from "../hooks/useIsMobile";
import SplitPane from "../components/SplitPane";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter,
  DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { MoreHorizontal, Pencil, Trash2, ChevronDown, Plus, Folder, Pin, Share2, Copy, Lock, Archive } from "lucide-react";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";

const C = {
  bg: "#0f0e0b", gold: "#c8a96e", goldFaint: "rgba(200,169,110,0.10)",
  goldMuted: "rgba(200,169,110,0.5)", text: "#e8dcc8",
  textMuted: "rgba(232,220,200,0.5)", border: "rgba(180,140,80,0.18)",
  surface: "rgba(22,20,15,0.98)", red: "#c0392b", green: "#27ae60",
};

const css = `
  @keyframes tb-fade  { from { opacity:0; transform:translateY(8px); } to { opacity:1; transform:translateY(0); } }
  .tb-title-trigger {
    display:inline-flex; align-items:center; gap:8px; min-width:0; max-width:min(68vw,520px);
    padding:8px 10px; border:1px solid transparent; border-radius:10px;
    background:transparent; color:${C.text}; font:inherit; font-size:14px;
    font-weight:600; cursor:pointer; transition:background .16s ease,border-color .16s ease,color .16s ease;
  }
  .tb-title-trigger:hover,.tb-title-trigger[aria-expanded="true"] {
    background:rgba(232,220,200,.055); border-color:rgba(180,140,80,.16);
  }
  .tb-title-trigger svg { flex-shrink:0; opacity:.58; transition:transform .18s ease,opacity .18s ease; }
  .tb-title-trigger[aria-expanded="true"] svg { transform:rotate(180deg); opacity:.9; }
  .tb-title-menu {
    width:340px; max-width:calc(100vw - 24px); padding:6px;
    border:1px solid rgba(190,160,112,.2); border-radius:14px;
    background:rgba(27,25,20,.97); color:#e8dcc8;
    box-shadow:0 18px 55px rgba(0,0,0,.48),0 2px 8px rgba(0,0,0,.22);
    backdrop-filter:blur(18px); -webkit-backdrop-filter:blur(18px);
    transform-origin:var(--radix-dropdown-menu-content-transform-origin);
  }
  .tb-title-menu[data-state="open"] { animation:tb-title-menu-in .17s cubic-bezier(.2,.8,.2,1) both; }
  .tb-title-menu[data-state="closed"] { animation:tb-title-menu-out .12s ease both; }
  @keyframes tb-title-menu-in { from { opacity:0; transform:translateY(-5px) scale(.985); } to { opacity:1; transform:translateY(0) scale(1); } }
  @keyframes tb-title-menu-out { from { opacity:1; transform:translateY(0) scale(1); } to { opacity:0; transform:translateY(-3px) scale(.99); } }
  .tb-title-menu-item {
    min-height:36px; padding:8px 10px !important; gap:10px !important;
    border-radius:8px !important; color:rgba(232,220,200,.88);
    font-size:13px !important; line-height:1.25;
    transition:background .12s ease,color .12s ease;
  }
  .tb-title-menu-item svg { width:15px; height:15px; color:rgba(232,220,200,.52); }
  .tb-title-menu-item[data-highlighted] { background:rgba(232,220,200,.075) !important; color:#f5ecdf !important; }
  .tb-title-menu-item[data-highlighted] svg { color:#d6bd91; }
  .tb-title-menu-item[data-disabled] { opacity:.38; }
  .tb-title-menu-label {
    padding:9px 10px 5px; color:rgba(232,220,200,.38);
    font-size:10px; font-weight:600; letter-spacing:.1em; text-transform:uppercase;
  }
  .tb-title-menu-separator { height:1px; margin:5px 4px; background:rgba(190,160,112,.13); }
  .tb-title-menu-scroll { max-height:190px; overflow-y:auto; overscroll-behavior:contain; }
  .tb-title-menu-scroll::-webkit-scrollbar { width:5px; }
  .tb-title-menu-scroll::-webkit-scrollbar-thumb { background:rgba(200,169,110,.2); border-radius:99px; }
  @media (prefers-reduced-motion:reduce) {
    .tb-title-menu[data-state="open"],.tb-title-menu[data-state="closed"],.tb-title-trigger,.tb-title-trigger svg { animation:none !important; transition:none !important; }
  }
  @keyframes tb-pulse { 0%,100% { opacity:0.4; } 50% { opacity:1; } }
  .tb-entry:hover { background: rgba(180,140,80,0.05) !important; }
  .tb-btn:hover   { border-color: rgba(200,169,110,0.6) !important; color: #c8a96e !important; }
  .tb-save:hover  { background: rgba(200,169,110,0.18) !important; }
  textarea.tb-area:focus { outline: none; border-color: rgba(180,140,80,0.4) !important; }
  .tb-journal-list { min-width: 0; border-right: 1px solid rgba(180,140,80,0.16); }
  .tb-journal-editor {
    min-width: 0;
    min-height: 0;
    height: 100%;
    background: #15130f;
  }

  /* Full-width, full-height journal writing surface */
  .tb-journal-writing-editing {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    width: 100%;
    max-width: none;
    height: 100%;
    margin: 0;
    padding: 0;
    overflow: hidden;
    box-sizing: border-box;
    background: #15130f;
  }

  .tb-composer-shell {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    width: 100%;
    height: 100%;
    overflow: hidden;
    border: none;
    border-radius: 0;
    background: #15130f;
  }

  .tb-composer-shell:focus-within {
    background: #15130f;
    box-shadow: none;
  }

  .tb-composer-textarea {
    display: block;
    flex: 1 1 auto;
    width: 100%;
    height: 100%;
    min-height: 0;
    padding: 30px 40px 20px;
    background: transparent !important;
    border: none !important;
    border-radius: 0 !important;
    outline: none !important;
    box-shadow: none !important;
    resize: none;
    box-sizing: border-box;
    overflow-y: auto;
  }

  .tb-composer-textarea:focus,
  .tb-composer-textarea:focus-visible {
    border: none !important;
    outline: none !important;
    box-shadow: none !important;
  }

  /* Keep the controls anchored at the bottom of the writing surface */
  .tb-composer-footer {
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    width: 100%;
    padding: 14px 24px 20px;
    border: none;
    background: #15130f;
    box-sizing: border-box;
  }

  .tb-voice-button {
    display: inline-flex !important;
    align-items: center;
    justify-content: center;
    width: 42px;
    height: 42px;
    padding: 0 !important;
    border: none !important;
    border-radius: 50% !important;
    background: rgba(200,169,110,0.12) !important;
    color: #c8a96e !important;
    font-size: 17px !important;
  }

  .tb-voice-button:hover {
    background: rgba(200,169,110,0.22) !important;
  }

  .tb-send-button {
    display: inline-flex !important;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    min-width: 44px;
    padding: 0 !important;
    border: none !important;
    border-radius: 50% !important;
    background: #c8a96e !important;
    color: #17140e !important;
    font-size: 25px !important;
    font-weight: 600;
    line-height: 1;
  }

  .tb-send-button:hover:not(:disabled) {
    background: #dfc18a !important;
    color: #17140e !important;
  }

  .tb-send-button:disabled {
    opacity: 0.35;
  }

  @media (max-width: 768px) {
    .tb-composer-textarea {
      padding: 20px 18px 12px;
    }

    .tb-composer-footer {
      padding: 12px 16px 16px;
    }
  }

  .tb-entry:focus-visible, .tb-btn:focus-visible, .tb-save:focus-visible { outline: 2px solid rgba(200,169,110,0.75); outline-offset: 2px; }
  @media (max-width: 768px) {
    .tb-journal-writing { padding: 20px 16px; }
    .tb-journal-toolbar { flex-wrap: wrap; }
    .tb-composer-shell { min-height: 280px; border-radius: 15px; }
    .tb-composer-textarea { min-height: 190px; padding: 16px; }
    .tb-composer-footer { padding: 10px 12px; }
  }
  @media (prefers-reduced-motion: reduce) {
    .tb-entry, .tb-btn, .tb-save { transition: none !important; }
    .tb-entry, .tb-journal-writing { animation: none !important; }
  }
`;

function injectStyles() {
  if (typeof document !== "undefined" && !document.getElementById("tb-styles")) {
    const el = document.createElement("style");
    el.id = "tb-styles"; el.textContent = css;
    document.head.appendChild(el);
  }
}

// ── Voice Recorder ────────────────────────────────────────────────────────────
function VoiceButton({ onTranscript, disabled }) {
  const [recording, setRecording] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState(null);
  const mediaRef = useRef(null);
  const chunksRef = useRef([]);

  async function start() {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream, { mimeType: "audio/webm" });
      chunksRef.current = [];
      mr.ondataavailable = e => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      mr.onstop = () => {
        stream.getTracks().forEach(t => t.stop());
        sendAudio();
      };
      mediaRef.current = mr;
      mr.start(200);
      setRecording(true);
    } catch {
      setError("Microphone access denied.");
    }
  }

  function stop() {
    if (mediaRef.current && mediaRef.current.state !== "inactive") {
      mediaRef.current.stop();
      setRecording(false);
      setProcessing(true);
    }
  }

  async function sendAudio() {
    const blob = new Blob(chunksRef.current, { type: "audio/webm" });
    if (blob.size < 100) {
      setProcessing(false);
      return;
    }

    const form = new FormData();
    form.append("file", blob, "recording.webm");

    try {
      const res = await authFetch(`${API}/transcribe`, {
        method: "POST",
        body: form,
      });
      if (!res.ok) throw new Error("Transcription failed");
      const d = await res.json();
      onTranscript(d.text);
    } catch {
      setError("Transcription failed. Try typing instead.");
    } finally {
      setProcessing(false);
    }
  }

  const label = recording ? "■ Stop" : processing ? "…" : "🎙";

  return (
    <div style={{ position: "relative" }}>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="tb-btn tb-voice-button"
        onClick={recording ? stop : start}
        disabled={disabled || processing}
        title={recording ? "Stop recording" : "Record voice entry"}
        style={{
          padding: "7px 12px",
          background: "transparent",
          borderColor: recording ? C.red : C.border,
          borderRadius: 8,
          color: recording ? C.red : C.goldMuted,
          fontSize: recording ? 13 : 15,
          fontFamily: "inherit",
          animation: recording ? "tb-pulse 1.2s ease infinite" : "none",
          transition: "all 0.2s",
        }}
      >
        {label}
      </Button>

      {error && (
        <div style={{
          position: "absolute",
          top: "calc(100% + 6px)",
          right: 0,
          background: "#1a0e0e",
          border: `1px solid ${C.red}`,
          borderRadius: 6,
          padding: "6px 10px",
          color: "#e07070",
          fontSize: 11,
          whiteSpace: "nowrap",
          zIndex: 10,
        }}>
          {error}
        </div>
      )}
    </div>
  );
}

// ── Concept tags (shown after save) ──────────────────────────────────────────
function ConceptTag({ label }) {
  return (
    <span style={{
      display: "inline-block", padding: "3px 10px",
      background: C.goldFaint, border: `1px solid ${C.border}`,
      borderRadius: 10, fontSize: 11, color: C.gold,
      marginRight: 5, marginBottom: 4,
    }}>{label}</span>
  );
}

// ── Entry list item ───────────────────────────────────────────────────────────
function parseDate(raw) {
  if (!raw) return null;
  const s = raw.replace(/(\.\d{3})\d+([+\-Z])/, "$1$2").replace(/(\.\d{3})\d+$/, "$1");
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}
function fmtDate(raw, opts) {
  const d = parseDate(raw);
  if (!d) return "—";
  return d.toLocaleDateString("en-US", opts || { month: "short", day: "numeric", year: "numeric" });
}
function EntryItem({ entry, isActive, onClick, onRename, onDelete }) {
  const label = fmtDate(entry.created_at);
  const excerpt = entry.excerpt || entry.content?.slice(0, 100) || "";

  return (
    <div
      className="tb-entry"
      onClick={onClick}
      style={{
        padding: "12px 16px",
        borderBottom: `1px solid ${C.border}`,
        cursor: "pointer",
        background: isActive ? C.goldFaint : "transparent",
        borderLeft: isActive ? `3px solid ${C.gold}` : "3px solid transparent",
        transition: "all 0.15s",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 4 }}>
        <span style={{ color: isActive ? C.gold : C.goldMuted, fontSize: 11, letterSpacing: "0.06em" }}>{label}</span>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{ color: C.textMuted, fontSize: 10 }}>{entry.word_count}w</span>
          <div onClick={(e) => e.stopPropagation()}>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label="Journal entry actions"
                  title="Entry actions"
                  onClick={(e) => e.stopPropagation()}
                  style={{
                    display: "grid", placeItems: "center", width: 28, height: 28,
                    border: "1px solid transparent", borderRadius: 6,
                    background: "transparent", color: C.textMuted, cursor: "pointer",
                  }}
                >
                  <MoreHorizontal size={16} />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                sideOffset={5}
                className="w-44 border border-[#393328] bg-[#191711] text-[#e8dcc8] shadow-xl"
                onClick={(e) => e.stopPropagation()}
              >
                <DropdownMenuItem
                  className="cursor-pointer gap-2 focus:bg-[#302a20] focus:text-[#f1e5d1]"
                  onSelect={onRename}
                >
                  <Pencil size={15} /> Rename
                </DropdownMenuItem>
                <DropdownMenuSeparator className="bg-[#393328]" />
                <DropdownMenuItem
                  className="cursor-pointer gap-2 text-red-400 focus:bg-red-950/40 focus:text-red-300"
                  onSelect={onDelete}
                >
                  <Trash2 size={15} /> Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </div>
      {entry.title ? (
        <div style={{ color: C.text, fontSize: 13, lineHeight: 1.45, fontWeight: 600, marginBottom: excerpt ? 3 : 0 }}>
          {entry.title}
        </div>
      ) : null}
      {excerpt && (
        <div style={{ color: entry.title ? C.textMuted : C.text, fontSize: 13, lineHeight: 1.5, fontStyle: entry.title ? "normal" : "italic" }}>
          {excerpt}{excerpt.length >= 280 ? "…" : ""}
        </div>
      )}
      {entry.concepts?.length > 0 && (
        <div style={{ marginTop: 6, display: "flex", flexWrap: "wrap", gap: 3 }}>
          {entry.concepts.slice(0, 3).map(c => (
            <span key={c} style={{ fontSize: 10, color: C.goldMuted }}>◎ {c}</span>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Folder pill ──────────────────────────────────────────────────────────────
function FolderPill({ label, count, active, onClick, onRename, onDelete, editable }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(label);

  function submitRename() {
    setEditing(false);
    if (name.trim() && name !== label) onRename?.(name.trim());
  }

  return (
    <div
      onClick={() => !editing && onClick()}
      style={{
        display: "flex", alignItems: "center", gap: 6,
        padding: "6px 10px",
        borderRadius: 3, cursor: "pointer",
        background: active ? C.goldFaint : "transparent",
        borderLeft: active ? `2px solid ${C.gold}` : "2px solid transparent",
        transition: "all 0.15s",
      }}
    >
      {editing ? (
        <input
          value={name}
          autoFocus
          onClick={e => e.stopPropagation()}
          onChange={e => setName(e.target.value)}
          onBlur={submitRename}
          onKeyDown={e => e.key === "Enter" && submitRename()}
          style={{
            flex: 1, background: "rgba(255,255,255,0.04)",
            border: `1px solid ${C.border}`, borderRadius: 3,
            padding: "2px 6px", color: C.text, fontSize: 12,
            fontFamily: "inherit", outline: "none",
          }}
        />
      ) : (
        <span style={{
          flex: 1, fontSize: 12.5,
          color: active ? C.gold : C.textMuted,
          whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
        }}>{label}</span>
      )}
      {count != null && !editing && (
        <span style={{ fontSize: 10, color: C.goldMuted, flexShrink: 0 }}>{count}</span>
      )}
      {editable && !editing && (
        <span style={{ display: "flex", gap: 4, flexShrink: 0 }}>
          <span
            onClick={e => { e.stopPropagation(); setEditing(true); }}
            style={{ fontSize: 11, color: "rgba(232,220,200,0.25)" }}
          >✎</span>
          <span
            onClick={e => { e.stopPropagation(); onDelete?.(); }}
            style={{ fontSize: 12, color: "rgba(232,220,200,0.25)" }}
          >×</span>
        </span>
      )}
    </div>
  );
}

// ── Folder suggestion strip ───────────────────────────────────────────────────
function SuggestionStrip({ suggestions, onAccept, onDismiss }) {
  const [expanded, setExpanded] = useState(false);
  if (!suggestions.length) return null;
  const top = suggestions[0];
  const rest = suggestions.length - 1;

  return (
    <div style={{
      margin: "10px 12px 0",
      padding: "10px 12px",
      background: "rgba(200,169,110,0.06)",
      border: `1px solid rgba(200,169,110,0.25)`,
      borderRadius: 4,
      animation: "tb-fade 0.3s ease",
    }}>
      <div style={{ color: C.goldMuted, fontSize: 10, letterSpacing: "0.1em", textTransform: "uppercase", marginBottom: 4 }}>
        Suggested folder
      </div>
      <div style={{ color: C.gold, fontSize: 14, marginBottom: 6 }}>{top.name}</div>
      <div style={{ color: C.textMuted, fontSize: 11.5, marginBottom: 8 }}>
        {top.entry_count} entries{top.rationale ? ` · ${top.rationale}` : ""}
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <button onClick={() => onAccept(top.id, top.name)} style={{
          padding: "4px 12px", background: "rgba(200,169,110,0.14)",
          border: `1px solid rgba(200,169,110,0.5)`, borderRadius: 3,
          color: C.gold, fontSize: 11, cursor: "pointer", fontFamily: "inherit",
        }}>Accept</button>
        <button onClick={() => onDismiss(top.id, false)} style={{
          padding: "4px 12px", background: "none",
          border: `1px solid ${C.border}`, borderRadius: 3,
          color: C.textMuted, fontSize: 11, cursor: "pointer", fontFamily: "inherit",
        }}>Not now</button>
      </div>
      {rest > 0 && (
        <div
          onClick={() => setExpanded(v => !v)}
          style={{ color: C.goldMuted, fontSize: 10.5, marginTop: 8, cursor: "pointer" }}
        >
          {expanded ? "Hide" : `+${rest} more suggestion${rest > 1 ? "s" : ""}`}
        </div>
      )}
      {expanded && suggestions.slice(1).map(s => (
        <div key={s.id} style={{ marginTop: 10, paddingTop: 10, borderTop: `1px solid ${C.border}` }}>
          <div style={{ color: C.gold, fontSize: 13, marginBottom: 4 }}>{s.name}</div>
          <div style={{ color: C.textMuted, fontSize: 11, marginBottom: 6 }}>{s.entry_count} entries</div>
          <div style={{ display: "flex", gap: 8 }}>
            <button onClick={() => onAccept(s.id, s.name)} style={{
              padding: "3px 10px", background: "rgba(200,169,110,0.14)",
              border: `1px solid rgba(200,169,110,0.5)`, borderRadius: 3,
              color: C.gold, fontSize: 10.5, cursor: "pointer", fontFamily: "inherit",
            }}>Accept</button>
            <button onClick={() => onDismiss(s.id, false)} style={{
              padding: "3px 10px", background: "none",
              border: `1px solid ${C.border}`, borderRadius: 3,
              color: C.textMuted, fontSize: 10.5, cursor: "pointer", fontFamily: "inherit",
            }}>Not now</button>
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────
export default function ThoughtBiography() {
  injectStyles();
  const isMobile = useIsMobile();

  const [entries,      setEntries]      = useState([]);
  const [activeId,     setActiveId]     = useState(null);
  const [draft,        setDraft]        = useState("");
  const [saving,       setSaving]       = useState(false);
  const [saveResult,   setSaveResult]   = useState(null);  // {concepts, summary}
  const [loading,      setLoading]      = useState(true);
  const [deleting,     setDeleting]     = useState(false);
  const [renameTarget, setRenameTarget] = useState(null);
  const [renameTitle,  setRenameTitle]  = useState("");
  const [renaming,     setRenaming]     = useState(false);
  const [renameError,  setRenameError]  = useState("");
  const [wordCount,    setWordCount]    = useState(0);
  const [mode,         setMode]         = useState("new"); // new | view
  const textareaRef = useRef(null);

  // ── Folders ──────────────────────────────────────────────────────────────
  const [folders,        setFolders]        = useState([]);
  const [suggestions,    setSuggestions]    = useState([]);
  const [activeFolderId, setActiveFolderId] = useState(null); // null = All Entries
  const [folderEntries,  setFolderEntries]  = useState([]);
  const [folderLoading,  setFolderLoading]  = useState(false);
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName,  setNewFolderName]  = useState("");

  const loadFolders = useCallback(async () => {
    try {
      const [fRes, sRes] = await Promise.all([
        authFetch(`${API}/folders`),
        authFetch(`${API}/folders/suggestions`),
      ]);
      const fData = fRes.ok ? await fRes.json() : { folders: [] };
      const sData = sRes.ok ? await sRes.json() : { suggestions: [] };
      setFolders(fData.folders || []);
      setSuggestions(sData.suggestions || []);
    } catch { /* offline — keep prior state */ }
  }, []);

  useEffect(() => { loadFolders(); }, [loadFolders]);

  async function selectFolder(folderId) {
    setActiveFolderId(folderId);
    if (folderId === null) return;
    setFolderLoading(true);
    try {
      const res = await authFetch(`${API}/folders/${folderId}/entries`);
      const data = await res.json();
      setFolderEntries(data.entries || []);
    } catch {
      setFolderEntries([]);
    } finally {
      setFolderLoading(false);
    }
  }

  async function acceptSuggestion(id, name) {
    try {
      const res = await authFetch(`${API}/folders/suggestions/${id}/accept`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      if (res.ok) await loadFolders();
    } catch {
      // Keep the current view unchanged if the request fails.
    }
  }

  async function dismissSuggestion(id, permanent) {
    try {
      await authFetch(`${API}/folders/suggestions/${id}/dismiss`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ permanent }),
      });
      setSuggestions(prev => prev.filter(s => s.id !== id));
    } catch {
      // Keep the current view unchanged if the request fails.
    }
  }

  async function renameFolder(id, name) {
    try {
      await authFetch(`${API}/folders/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      await loadFolders();
    } catch {
      // Keep the current view unchanged if the request fails.
    }
  }

  async function deleteFolderHandler(id) {
    if (!window.confirm("Delete this folder? Entries inside it will be unfiled, not deleted.")) return;
    try {
      await authFetch(`${API}/folders/${id}`, { method: "DELETE" });
      if (activeFolderId === id) setActiveFolderId(null);
      await loadFolders();
    } catch {
      // Keep the current view unchanged if the request fails.
    }
  }

  async function createFolder() {
    if (!newFolderName.trim()) return;
    try {
      const res = await authFetch(`${API}/folders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newFolderName.trim() }),
      });
      if (res.ok) {
        setNewFolderName("");
        setCreatingFolder(false);
        await loadFolders();
      }
    } catch {
      // Keep the current view unchanged if the request fails.
    }
  }

  // Load entry list
  const loadEntries = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch(`${API}/entries?limit=50`);
      if (res.ok) {
        const d = await res.json();
        setEntries(d.entries || []);
      }
    } catch {
      // Offline — keep the current empty-list fallback.
    }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { loadEntries(); }, [loadEntries]);

  // Word count
  useEffect(() => {
    setWordCount(draft.trim().split(/\s+/).filter(Boolean).length);
  }, [draft]);

  // Auto-focus textarea on new mode
  useEffect(() => {
    if (mode === "new" && textareaRef.current) textareaRef.current.focus();
  }, [mode]);

  function startNew() {
    setMode("new");
    setActiveId(null);
    setDraft("");
    setSaveResult(null);
  }

  const [openEntryLoading, setOpenEntryLoading] = useState(false);
  const [workspaces, setWorkspaces]         = useState(null); // null = not loaded yet
  const [publishedTo, setPublishedTo]       = useState({});   // { entry_id: workspace_id | null }
  const [publishStatus, setPublishStatus]   = useState("");   // feedback label
  const [showPublish, setShowPublish]       = useState(false);

  async function openEntry(entry) {
    setMode("view");
    setActiveId(entry.id);
    setSaveResult(null);
    setShowPublish(false);
    setPublishStatus("");
    // Lazy-load workspaces for the publish dropdown
    if (workspaces === null) {
      authFetch(`${API}/teams/me`)
        .then(r => r.ok ? r.json() : [])
        .then(setWorkspaces);
    }
    // List/folder responses don't include full content — fetch it.
    if (entry.content != null) {
      setDraft(entry.content);
      return;
    }
    setOpenEntryLoading(true);
    setDraft("");
    try {
      const res = await authFetch(`${API}/entries/${entry.id}`);
      if (res.ok) {
        const full = await res.json();
        setDraft(full.content || "");
      }
    } catch {
      setDraft("");
    } finally {
      setOpenEntryLoading(false);
    }
  }

  async function handlePublish(workspaceId) {
    if (!activeEntry) return;
    const eid = activeEntry.id;
    const alreadyPublished = publishedTo[eid] === workspaceId;
    const url = `${API}/entries/${eid}/publish?workspace_id=${workspaceId}`;
    const method = alreadyPublished ? "DELETE" : "POST";
    setPublishStatus("Saving…");
    const res = await authFetch(url, { method });
    if (res.ok) {
      setPublishedTo(p => ({ ...p, [eid]: alreadyPublished ? null : workspaceId }));
      setPublishStatus(alreadyPublished ? "Unpublished" : "✓ Published to team");
    } else {
      const d = await res.json().catch(() => ({}));
      setPublishStatus(d.detail?.message || d.detail || "Failed");
    }
    setShowPublish(false);
    setTimeout(() => setPublishStatus(""), 3000);
  }

  async function saveEntry() {
    if (!draft.trim() || saving) return;
    setSaving(true);
    setSaveResult(null);
    try {
      const res = await authFetch(`${API}/entries`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: draft }),
      });
      if (res.status === 402) return; // no subscription — the global <TrialGate /> prompts the trial
      if (!res.ok) throw new Error("Save failed");
      const d = await res.json();
      setSaveResult(d);
      await loadEntries();
      await loadFolders(); // new entry may have been auto-filed or triggered a suggestion
      if (activeFolderId !== null) await selectFolder(activeFolderId);
      // Stay in the textarea so writer can keep going
      setTimeout(() => setSaveResult(null), 6000);
    } catch {
      setSaveResult({ error: "Save failed — check connection." });
    } finally {
      setSaving(false);
    }
  }

  async function deleteEntry(id) {
    if (!window.confirm("Delete this entry? This cannot be undone.")) return;
    setDeleting(true);
    try {
      const response = await authFetch(`${API}/entries/${id}`, { method: "DELETE" });
      if (!response.ok) return;
      await loadEntries();
      await loadFolders();
      if (activeFolderId !== null) await selectFolder(activeFolderId);
      startNew();
    } catch {
      // Keep the current view unchanged if deletion fails.
    }
    finally { setDeleting(false); }
  }

  async function saveEntryRename(e) {
    e?.preventDefault();
    if (!renameTarget || !renameTitle.trim() || renaming) return;

    const title = renameTitle.trim();
    setRenaming(true);
    setRenameError("");
    try {
      const response = await authFetch(`${API}/entries/${renameTarget.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title }),
      });
      if (!response.ok) {
        setRenameError("Could not rename this entry.");
        return;
      }

      setEntries((prev) => prev.map((entry) =>
        entry.id === renameTarget.id ? { ...entry, title } : entry
      ));
      setFolderEntries((prev) => prev.map((entry) =>
        entry.id === renameTarget.id ? { ...entry, title } : entry
      ));
      setRenameTarget(null);
      setRenameTitle("");
    } catch {
      setRenameError("Could not rename this entry. Check your connection.");
    } finally {
      setRenaming(false);
    }
  }

  function handleVoiceTranscript(text) {
    setDraft(prev => prev ? prev + "\n\n" + text : text);
    setMode("new");
    if (textareaRef.current) textareaRef.current.focus();
  }

  // Keyboard shortcut: Ctrl+Enter to save
  function handleKeyDown(e) {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") saveEntry();
  }

  const visibleEntries = activeFolderId === null ? entries : folderEntries;
  const activeEntry = visibleEntries.find(e => e.id === activeId) || entries.find(e => e.id === activeId);

  return (
    <div style={{
      display: "flex", height: "100%",
      fontFamily: "var(--font-sans)",
      color: C.text,
    }}>

      {/* ── Entry list (left) ─────────────────────────────────────── */}
      <SplitPane id="journal" disabled left={null}>

      {/* ── Writing area (right) ──────────────────────────────────── */}
      <div className="tb-journal-editor" style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>


        {creatingFolder && <form onSubmit={(e) => { e.preventDefault(); createFolder(); }} style={{ display: "flex", gap: 8, padding: "10px 24px", borderBottom: "1px solid " + C.border }}>
          <input autoFocus value={newFolderName} onChange={(e) => setNewFolderName(e.target.value)} placeholder="Folder name" aria-label="Folder name" style={{ flex: 1, minWidth: 0, padding: "7px 10px", border: "1px solid " + C.border, borderRadius: 5, background: "#100f0c", color: C.text, font: "inherit" }} />
          <button type="submit" disabled={!newFolderName.trim()} className="tb-btn" style={{ padding: "6px 12px", border: "1px solid " + C.border, borderRadius: 5, background: C.goldFaint, color: C.gold, cursor: "pointer" }}>Create</button>
          <button type="button" onClick={() => { setCreatingFolder(false); setNewFolderName(""); }} className="tb-btn" style={{ padding: "6px 10px", border: "1px solid " + C.border, borderRadius: 5, background: "transparent", color: C.textMuted, cursor: "pointer" }}>Cancel</button>
        </form>}

        <SuggestionStrip suggestions={suggestions} onAccept={acceptSuggestion} onDismiss={dismissSuggestion} />

        {/* Toolbar */}
        <div className="tb-journal-toolbar" style={{
          padding: isMobile ? "10px 16px" : "10px 28px",
          borderBottom: `1px solid ${C.border}`,
          display: "flex", alignItems: "center", gap: 10,
          background: "rgba(14,13,10,0.4)",
        }}>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" aria-label="Journal entry options" className="tb-title-trigger">
                <span className="min-w-0 overflow-hidden text-ellipsis whitespace-nowrap">{mode === "view" && activeEntry ? (activeEntry.title || fmtDate(activeEntry.created_at)) : "New journal entry"}</span>
                <ChevronDown size={15} />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" sideOffset={7} collisionPadding={12} className="tb-title-menu">
              <DropdownMenuItem className="tb-title-menu-item" onSelect={startNew}><Plus /> <span>New journal entry</span><span className="ml-auto text-xs text-[#8f8677]">N</span></DropdownMenuItem>
              <DropdownMenuItem className="tb-title-menu-item" onSelect={() => setCreatingFolder(true)}><Folder /> New folder</DropdownMenuItem>
              <DropdownMenuSeparator className="tb-title-menu-separator" />
              <div className="tb-title-menu-label">Browse journal</div>
              <DropdownMenuItem className={`tb-title-menu-item ${activeFolderId === null ? "text-[#d9bd8b]" : ""}`} onSelect={() => selectFolder(null)}><span className="flex-1">All entries</span>{activeFolderId === null ? <span className="text-[#c8a96e]">✓</span> : null}</DropdownMenuItem>
              {folders.length > 0 && <div className="tb-title-menu-scroll">
                {folders.map((folder) => <DropdownMenuItem key={folder.id} className={`tb-title-menu-item ${activeFolderId === folder.id ? "text-[#d9bd8b]" : ""}`} onSelect={() => selectFolder(folder.id)}><Folder /><span className="min-w-0 flex-1 truncate">{folder.name}</span>{activeFolderId === folder.id ? <span className="text-[#c8a96e]">✓</span> : null}</DropdownMenuItem>)}
              </div>}
              {visibleEntries.length > 0 && <>
                <DropdownMenuSeparator className="tb-title-menu-separator" />
                <div className="tb-title-menu-label">{activeFolderId === null ? "Recent entries" : "Entries in folder"}</div>
                <div className="tb-title-menu-scroll">
                  {visibleEntries.slice(0, 30).map((entry) => <DropdownMenuItem key={entry.id} className={`tb-title-menu-item ${entry.id === activeId ? "text-[#d9bd8b]" : ""}`} onSelect={() => openEntry(entry)}>
                    <span className="min-w-0 flex-1 truncate">{entry.title || fmtDate(entry.created_at)}</span>
                    {entry.id === activeId ? <span className="text-[#c8a96e]" aria-label="Current entry">✓</span> : null}
                  </DropdownMenuItem>)}
                </div>
              </>}
              {activeEntry && <>
                <DropdownMenuSeparator className="tb-title-menu-separator" />
                <div className="tb-title-menu-label">Entry actions</div>
                <DropdownMenuItem disabled className="tb-title-menu-item"><Pin /> Pin</DropdownMenuItem>
                <DropdownMenuItem className="tb-title-menu-item" onSelect={() => { setRenameTarget(activeEntry); setRenameTitle(activeEntry.title || ""); setRenameError(""); }}><Pencil /> Rename</DropdownMenuItem>
                {workspaces && workspaces.length > 0 && <DropdownMenuItem className="tb-title-menu-item" onSelect={() => setShowPublish(true)}><Share2 /> Share</DropdownMenuItem>}
                <DropdownMenuItem disabled className="tb-title-menu-item"><Copy /> Copy link</DropdownMenuItem>
                <DropdownMenuItem disabled className="tb-title-menu-item"><Lock /> Lock</DropdownMenuItem>
                <DropdownMenuSeparator className="tb-title-menu-separator" />
                <div className="tb-title-menu-label">Move to folder</div>
                {folders.map((folder) => <DropdownMenuItem key={folder.id} className="tb-title-menu-item" onSelect={async () => { const response = await authFetch(`${API}/folders/${folder.id}/entries/${activeEntry.id}`, { method: "POST" }); if (response.ok) { await loadFolders(); if (activeFolderId !== null) await selectFolder(activeFolderId); } }}><Folder /><span className="min-w-0 flex-1 truncate">{folder.name}</span></DropdownMenuItem>)}
                <DropdownMenuItem disabled className="tb-title-menu-item"><Archive /> Archive</DropdownMenuItem>
                <DropdownMenuSeparator className="tb-title-menu-separator" />
                <DropdownMenuItem className="tb-title-menu-item text-red-400 data-[highlighted]:bg-red-950/35 data-[highlighted]:text-red-300" onSelect={() => deleteEntry(activeEntry.id)}><Trash2 /> Delete entry</DropdownMenuItem>
              </>}
            </DropdownMenuContent>
          </DropdownMenu>
          {mode === "view" && activeEntry ? (
            <>
              <span style={{ color: C.goldMuted, fontSize: 12, flex: 1 }}>
                {fmtDate(activeEntry.created_at, { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
              </span>
              <button
                className="tb-btn"
                onClick={() => { setMode("new"); }}
                style={{
                  padding: "5px 12px", background: "none",
                  border: `1px solid ${C.border}`, borderRadius: 3,
                  color: C.goldMuted, fontSize: 11, cursor: "pointer",
                  fontFamily: "inherit", transition: "all 0.2s",
                }}
              >
                Edit
              </button>


              {/* Publish to team */}
              {workspaces && workspaces.length > 0 && (
                <div style={{ position: "relative" }}>
                  <button
                    className="tb-btn"
                    onClick={() => setShowPublish(p => !p)}
                    style={{
                      padding: "5px 12px", background: publishedTo[activeEntry?.id] ? "rgba(200,169,110,0.15)" : "none",
                      border: `1px solid ${publishedTo[activeEntry?.id] ? C.gold : C.border}`, borderRadius: 3,
                      color: publishedTo[activeEntry?.id] ? C.gold : C.goldMuted,
                      fontSize: 11, cursor: "pointer", fontFamily: "inherit", transition: "all 0.2s",
                    }}
                  >
                    {publishedTo[activeEntry?.id] ? "✓ Shared" : "Share to team"}
                  </button>
                  {showPublish && (
                    <div style={{
                      position: "absolute", top: "calc(100% + 6px)", right: 0, zIndex: 100,
                      background: "#1a1a1a", border: `1px solid ${C.border}`, borderRadius: 8,
                      minWidth: 180, boxShadow: "0 8px 24px rgba(0,0,0,0.5)",
                    }}>
                      <div style={{ padding: "8px 14px 6px", fontSize: 10, color: C.textMuted, letterSpacing: "0.1em", textTransform: "uppercase" }}>
                        Publish to workspace
                      </div>
                      {workspaces.map(ws => (
                        <button key={ws.id} onClick={() => handlePublish(ws.id)}
                          style={{
                            display: "block", width: "100%", padding: "9px 14px",
                            background: publishedTo[activeEntry?.id] === ws.id ? "rgba(200,169,110,0.1)" : "none",
                            border: "none", borderTop: `1px solid ${C.border}`,
                            color: publishedTo[activeEntry?.id] === ws.id ? C.gold : C.text,
                            fontSize: 12, cursor: "pointer", textAlign: "left", fontFamily: "inherit",
                          }}
                        >
                          {publishedTo[activeEntry?.id] === ws.id ? "✓ " : ""}{ws.name}
                          {publishedTo[activeEntry?.id] === ws.id && (
                            <span style={{ float: "right", fontSize: 10, color: C.textMuted }}>Unpublish</span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {publishStatus && (
                <span style={{ fontSize: 11, color: publishStatus.startsWith("✓") ? C.gold : "#e07070", marginLeft: 4 }}>
                  {publishStatus}
                </span>
              )}
            </>
          ) : (
            <>
              <span style={{ color: C.textMuted, fontSize: 11, flex: 1, letterSpacing: "0.08em" }}>
                {new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
                {wordCount > 0 && <span style={{ marginLeft: 10, color: C.goldMuted }}>{wordCount} words</span>}
              </span>

            </>
          )}
        </div>

        {/* Textarea / view */}
        <div className={`tb-journal-writing ${mode !== "view" ? "tb-journal-writing-editing" : ""}`}>
          {mode === "view" ? (
            openEntryLoading ? (
              <div style={{ color: C.textMuted, fontSize: 14 }}>Loading…</div>
            ) : (
              <div style={{
                color: C.text, fontSize: 17, lineHeight: 1.9,
                fontFamily: "'EB Garamond', Georgia, serif",
                whiteSpace: "pre-wrap", animation: "tb-fade 0.3s ease",
              }}>
                {draft}
              </div>
            )
          ) : (
            <div className="tb-composer-shell">
              <Textarea
                ref={textareaRef}
                className="tb-area tb-composer-textarea border-0 rounded-none bg-transparent shadow-none focus-visible:border-0 focus-visible:ring-0"
                value={draft}
                onChange={e => setDraft(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={
                  `${new Date().getHours() < 12 ? "Good morning" : new Date().getHours() < 17 ? "Good afternoon" : "Good evening"}. What are you thinking about?`
                }
                style={{
                  color: C.text, fontSize: 17, lineHeight: 1.9,
                  fontFamily: "'EB Garamond', Georgia, serif",
                  caretColor: C.gold,
                }}
              />
              <div className="tb-composer-footer">
                <VoiceButton onTranscript={handleVoiceTranscript} disabled={saving} />
                <Button
                  type="button"
                  variant="default"
                  className="tb-send-button"
                  onClick={saveEntry}
                  disabled={saving || !draft.trim()}
                  aria-label={saving ? "Saving entry" : "Save entry"}
                  title={saving ? "Saving entry" : "Save entry"}
                >
                  {saving ? "…" : "↑"}
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Concepts saved notification */}
        {saveResult && !saveResult.error && (
          <div style={{
            padding: "12px 28px",
            borderTop: `1px solid ${C.border}`,
            background: "rgba(200,169,110,0.05)",
            animation: "tb-fade 0.4s ease",
          }}>
            <div style={{ color: C.goldMuted, fontSize: 11, letterSpacing: "0.1em", marginBottom: 6 }}>
              ✓ SAVED  ·  CONCEPTS EXTRACTED
            </div>
            <div style={{ display: "flex", flexWrap: "wrap" }}>
              {saveResult.concepts?.map(c => (
                <ConceptTag key={c.label || c} label={c.label || c} />
              ))}
            </div>
            {saveResult.summary && (
              <div style={{ color: C.textMuted, fontSize: 12, marginTop: 6, fontStyle: "italic" }}>
                {saveResult.summary}
              </div>
            )}
          </div>
        )}
        {saveResult?.error && (
          <div style={{
            padding: "10px 28px",
            borderTop: `1px solid ${C.border}`,
            background: "rgba(192,57,43,0.05)",
            color: "#e07070", fontSize: 12,
          }}>
            {saveResult.error}
          </div>
        )}
      </div>
      </SplitPane>

      <Dialog
        open={!!renameTarget}
        onOpenChange={(open) => {
          if (!open && !renaming) {
            setRenameTarget(null);
            setRenameError("");
          }
        }}
      >
        <DialogContent className="border-[#393328] bg-[#191711] text-[#e8dcc8] sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Rename journal entry</DialogTitle>
            <DialogDescription className="text-[#a69a85]">
              Give this entry a short title. Its original writing will remain unchanged.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={saveEntryRename} className="space-y-4">
            <input
              autoFocus
              maxLength={80}
              value={renameTitle}
              onChange={(e) => setRenameTitle(e.target.value)}
              placeholder="Entry title"
              aria-label="Journal entry title"
              className="h-10 w-full rounded-md border border-[#393328] bg-[#100f0c] px-3 text-sm text-[#e8dcc8] outline-none focus:border-[#c8a96e]"
            />
            {renameError && <p className="text-sm text-red-400">{renameError}</p>}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={renaming}
                onClick={() => setRenameTarget(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={renaming || !renameTitle.trim()}>
                {renaming ? "Saving…" : "Save changes"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}