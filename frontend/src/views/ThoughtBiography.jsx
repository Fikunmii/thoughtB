import { useState, useEffect, useRef, useCallback } from "react";
import { authFetch } from "../auth/authService";
import { useIsMobile } from "../hooks/useIsMobile";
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
import { MoreHorizontal, Pencil, Trash2, Pin, Archive, RotateCcw, Search, ChevronDown, Plus } from "lucide-react";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";

const C = {
  bg: "#0f0e0b", gold: "#c8a96e", goldFaint: "rgba(200,169,110,0.10)",
  goldMuted: "rgba(200,169,110,0.5)", text: "#e8dcc8",
  textMuted: "rgba(232,220,200,0.5)", border: "rgba(180,140,80,0.18)",
  surface: "rgba(22,20,15,0.98)", red: "#c0392b", green: "#27ae60",
};

const css = `
  @keyframes tb-fade  { from { opacity:0; transform:translateY(8px); } to { opacity:1; transform:translateY(0); } }
  @keyframes tb-pulse { 0%,100% { opacity:0.4; } 50% { opacity:1; } }
  .tb-entry:hover { background: rgba(180,140,80,0.05) !important; }
  .tb-btn:hover   { border-color: rgba(200,169,110,0.6) !important; color: #c8a96e !important; }
  .tb-save:hover  { background: rgba(200,169,110,0.18) !important; }
  textarea.tb-area:focus { outline: none; border-color: rgba(180,140,80,0.4) !important; }
  .tb-journal-list { min-width: 0; border-right: 1px solid rgba(180,140,80,0.16); }
  .tb-journal-title-trigger {
    display:flex; align-items:center; gap:9px;
    max-width:min(520px,70vw); padding:8px 11px;
    border:1px solid transparent; border-radius:9px;
    background:transparent; color:#e8dcc8;
    font:inherit; font-size:15px; font-weight:600; cursor:pointer;
  }
  .tb-journal-title-trigger:hover,
  .tb-journal-title-trigger[data-state="open"] {
    background:rgba(232,220,200,.055);
    border-color:rgba(180,140,80,.2);
  }
  .tb-journal-title-trigger span {
    overflow:hidden; text-overflow:ellipsis; white-space:nowrap;
  }
  .tb-journal-title-trigger svg { flex-shrink:0; color:rgba(232,220,200,.55); }
  .tb-journal-title-menu {
    width:min(340px,calc(100vw - 24px));
    max-height:min(440px,70vh); overflow-y:auto; padding:7px;
    border:1px solid rgba(180,140,80,.22); border-radius:13px;
    background:rgba(25,23,17,.98); color:#e8dcc8;
    box-shadow:0 18px 55px rgba(0,0,0,.48);
    backdrop-filter:blur(18px);
  }
  .tb-journal-title-menu [role="menuitem"] {
    min-height:38px; gap:10px; border-radius:7px;
    color:#e8dcc8; cursor:pointer;
  }
  .tb-journal-title-menu [role="menuitem"]:focus {
    background:rgba(200,169,110,.12); color:#f1e5d1;
  }
  .tb-journal-recent-title {
    display:block; padding:9px 9px 5px;
    color:rgba(232,220,200,.42); font-size:11px;
    letter-spacing:.07em; text-transform:uppercase;
  }
  .tb-journal-recent-name {
    min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;
  }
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
function groupJournalEntries(entries) {
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const daysAgo = (date, days) => {
    const cutoff = new Date(startToday);
    cutoff.setDate(cutoff.getDate() - days);
    return date >= cutoff;
  };

  const pinned = entries.filter(e => e.pinned);
  const ordinary = entries.filter(e => !e.pinned);
  const groups = [];

  if (pinned.length) groups.push({ title: "Pinned", entries: pinned });

  const buckets = new Map();
  for (const entry of ordinary) {
    const date = parseDate(entry.created_at);
    let title = "Older";

    if (date && date >= startToday) title = "Today";
    else if (date && daysAgo(date, 7)) title = "Previous 7 days";
    else if (date && daysAgo(date, 30)) title = "Previous 30 days";
    else if (date) title = date.toLocaleDateString("en-US", { month: "long", year: "numeric" });

    if (!buckets.has(title)) buckets.set(title, []);
    buckets.get(title).push(entry);
  }

  for (const [title, grouped] of buckets) {
    groups.push({ title, entries: grouped });
  }
  return groups;
}

function EntryItem({ entry, isActive, onClick, onRename, onDelete, onTogglePin, onArchive, archivedView, onRestore }) {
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
                {!archivedView && (
                  <>
                    <DropdownMenuItem
                      className="cursor-pointer gap-2 focus:bg-[#302a20] focus:text-[#f1e5d1]"
                      onSelect={onTogglePin}
                    >
                      <Pin size={15} /> {entry.pinned ? "Unpin" : "Pin"}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      className="cursor-pointer gap-2 focus:bg-[#302a20] focus:text-[#f1e5d1]"
                      onSelect={onRename}
                    >
                      <Pencil size={15} /> Rename
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      className="cursor-pointer gap-2 focus:bg-[#302a20] focus:text-[#f1e5d1]"
                      onSelect={onArchive}
                    >
                      <Archive size={15} /> Archive
                    </DropdownMenuItem>
                  </>
                )}
                {archivedView && (
                  <DropdownMenuItem
                    className="cursor-pointer gap-2 focus:bg-[#302a20] focus:text-[#f1e5d1]"
                    onSelect={onRestore}
                  >
                    <RotateCcw size={15} /> Restore
                  </DropdownMenuItem>
                )}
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
  const [showBrowsePanel, setShowBrowsePanel] = useState(false);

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
  const [searchQuery, setSearchQuery] = useState("");
  const [archiveView, setArchiveView] = useState(false);
  const [archivedEntries, setArchivedEntries] = useState([]);
  const [archiveLoading, setArchiveLoading] = useState(false);
  const [serverSearchEntries, setServerSearchEntries] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);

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
      const pageSize = 100;
      let allEntries = [];
      let total = Infinity;

      while (allEntries.length < total) {
        const offset = allEntries.length;
        const res = await authFetch(
          `${API}/entries?limit=${pageSize}&offset=${offset}`
        );

        if (!res.ok) {
          throw new Error(`Failed to load journal entries: ${res.status}`);
        }

        const data = await res.json();
        const page = data.entries || [];

        total = Number(data.total ?? page.length);
        allEntries = [...allEntries, ...page];

        if (page.length === 0) break;
      }

      setEntries(allEntries);
    } catch (error) {
      console.error("Unable to load all journal entries:", error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadEntries(); }, [loadEntries]);

  const loadArchivedEntries = useCallback(async () => {
    setArchiveLoading(true);
    try {
      const pageSize = 100;
      let allEntries = [];
      let total = Infinity;

      while (allEntries.length < total) {
        const offset = allEntries.length;
        const res = await authFetch(
          `${API}/entries/archived?limit=${pageSize}&offset=${offset}`
        );

        if (!res.ok) {
          throw new Error(`Failed to load archived entries: ${res.status}`);
        }

        const data = await res.json();
        const page = data.entries || [];

        total = Number(data.total ?? page.length);
        allEntries = [...allEntries, ...page];

        if (page.length === 0) break;
      }

      setArchivedEntries(allEntries);
    } catch (error) {
      console.error("Unable to load all archived entries:", error);
    } finally {
      setArchiveLoading(false);
    }
  }, []);

  async function updateEntryFlag(entry, field, value) {
    const response = await authFetch(`${API}/entries/${entry.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [field]: value }),
    });
    if (!response.ok) return false;

    const update = item => item.id === entry.id ? { ...item, [field]: value } : item;
    setEntries(prev => prev.map(update));
    setFolderEntries(prev => prev.map(update));
    setArchivedEntries(prev => prev.map(update));
    return true;
  }

  async function toggleEntryPin(entry) {
    await updateEntryFlag(entry, "pinned", !entry.pinned);
  }

  async function archiveEntry(entry) {
    if (await updateEntryFlag(entry, "archived", true)) {
      setEntries(prev => prev.filter(item => item.id !== entry.id));
      setFolderEntries(prev => prev.filter(item => item.id !== entry.id));
      if (activeId === entry.id) startNew();
      await loadFolders();
    }
  }

  async function restoreEntry(entry) {
    if (await updateEntryFlag(entry, "archived", false)) {
      setArchivedEntries(prev => prev.filter(item => item.id !== entry.id));
      await loadEntries();
    }
  }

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
    setShowBrowsePanel(false);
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
    setShowBrowsePanel(false);
    setMobileShowList(false);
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
      setArchivedEntries((prev) => prev.map((entry) =>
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

  useEffect(() => {
    function handleJournalShortcut(event) {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target;
      if (target instanceof HTMLElement && (
        target.isContentEditable ||
        ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) ||
        target.closest('[role="dialog"]')
      )) return;

      const key = event.key.toLowerCase();
      const selected = archiveView
        ? archivedEntries.find(item => item.id === activeId)
        : (activeFolderId === null ? entries : folderEntries).find(item => item.id === activeId);

      if (!selected) return;
      if (key === "p" && !archiveView) {
        event.preventDefault();
        toggleEntryPin(selected);
      } else if (key === "a" && !archiveView) {
        event.preventDefault();
        archiveEntry(selected);
      } else if (key === "r" && !archiveView) {
        event.preventDefault();
        setRenameTarget(selected);
        setRenameTitle(selected.title || "");
        setRenameError("");
      }
    }

    window.addEventListener("keydown", handleJournalShortcut);
    return () => window.removeEventListener("keydown", handleJournalShortcut);
  }, [archiveView, archivedEntries, activeId, activeFolderId, entries, folderEntries]);

  useEffect(() => {
    const query = searchQuery.trim().slice(0, 200);

    // Folder entries already contain their full content, so keep folder
    // searches local. All Entries and Archive use the backend search.
    if (!query || (!archiveView && activeFolderId !== null)) {
      setSearchLoading(false);
      setServerSearchEntries([]);
      return;
    }

    let cancelled = false;
    setSearchLoading(true);

    const timer = setTimeout(async () => {
      try {
        const pageSize = 100;
        let allEntries = [];
        let total = Infinity;

        while (allEntries.length < total) {
          const offset = allEntries.length;
          const params = new URLSearchParams({
            q: query,
            archived: String(archiveView),
            limit: String(pageSize),
            offset: String(offset),
          });

          const res = await authFetch(`${API}/entries/search?${params}`);

          if (!res.ok) {
            throw new Error(`Journal search failed: ${res.status}`);
          }

          const data = await res.json();
          const page = data.entries || [];

          total = Number(data.total ?? page.length);
          allEntries = [...allEntries, ...page];

          if (page.length === 0) break;
        }

        if (!cancelled) {
          setServerSearchEntries(allEntries);
        }
      } catch (error) {
        console.error("Unable to search journal entries:", error);
        if (!cancelled) setServerSearchEntries([]);
      } finally {
        if (!cancelled) setSearchLoading(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery, archiveView, activeFolderId]);

  const visibleEntries = archiveView
    ? archivedEntries
    : (activeFolderId === null ? entries : folderEntries);

  const useServerSearch = archiveView || activeFolderId === null;
  const searchedEntries = searchQuery.trim() && useServerSearch
    ? serverSearchEntries
    : visibleEntries.filter(entry => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return true;
        return [entry.title, entry.excerpt, entry.content, ...(entry.concepts || [])]
          .filter(Boolean).join(" ").toLowerCase().includes(q);
      });

  const displayGroups = archiveView
    ? [{ title: "Archived", entries: searchedEntries }]
    : groupJournalEntries(searchedEntries);
  const activeEntry = visibleEntries.find(e => e.id === activeId) || entries.find(e => e.id === activeId);

  return (
    <div style={{
      display: "flex", height: "100%",
      fontFamily: "var(--font-sans)",
      color: C.text,
    }}>

      {/* ── Writing area (right) ──────────────────────────────────── */}
      <div className="tb-journal-editor" style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>

        {/* Journal title navigation */}
        <header style={{
          display: "flex", alignItems: "center",
          minHeight: 58, padding: isMobile ? "8px 12px" : "8px 24px",
          borderBottom: `1px solid ${C.border}`, flexShrink: 0,
        }}>
          <div style={{ position: "relative" }}>
            <button type="button" className="tb-journal-title-trigger"
              aria-label="Open journal navigation"
              aria-expanded={showBrowsePanel}
              onClick={() => setShowBrowsePanel(value => !value)}>
              <span>{archiveView ? "Archived entries" : activeEntry?.title || "New entry"}</span>
              <ChevronDown size={16} />
            </button>
            {showBrowsePanel && (
              <div className="tb-journal-title-menu" role="dialog" aria-label="Browse journal entries"
                style={{ position: "absolute", top: "calc(100% + 8px)", left: 0, zIndex: 1000, width: "min(440px, calc(100vw - 24px))", maxWidth: "calc(100vw - 24px)", padding: 0 }}>
              <div style={{ padding: "10px 14px", borderBottom: `1px solid ${C.border}`, color: C.goldMuted, fontSize: 11, letterSpacing: "0.1em", textTransform: "uppercase" }}>
                Browse your journal
              </div>
              <div className="tb-journal-list" style={{
        width: "min(420px, calc(100vw - 32px))", height: "min(70vh, 680px)", maxHeight: "70vh", flexShrink: 0,
        display: "flex", flexDirection: "column",
        background: "rgba(14,13,10,0.6)",
      }}>
        {/* Header */}
        <div style={{
          padding: "14px 16px",
          borderBottom: `1px solid ${C.border}`,
          display: "flex", alignItems: "center", justifyContent: "space-between",
        }}>
          <span style={{ color: C.goldMuted, fontSize: 11, letterSpacing: "0.12em", textTransform: "uppercase" }}>
            {archiveView ? `${archivedEntries.length} archived` : `${entries.length} ${entries.length === 1 ? "entry" : "entries"}`}
          </span>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button
            type="button"
            onClick={async () => {
              const next = !archiveView;
              setArchiveView(next);
              setSearchQuery("");
              if (next) await loadArchivedEntries();
              else if (activeFolderId !== null) await selectFolder(activeFolderId);
            }}
            style={{
              padding: "4px 8px", background: archiveView ? C.goldFaint : "none",
              border: `1px solid ${C.border}`, borderRadius: 3,
              color: archiveView ? C.gold : C.goldMuted, fontSize: 11, cursor: "pointer",
            }}
          >{archiveView ? "← Entries" : "Archive"}</button>
          <button
            className="tb-btn"
            onClick={startNew}
            style={{
              padding: "4px 10px", background: "none",
              border: `1px solid ${C.border}`, borderRadius: 3,
              color: C.goldMuted, fontSize: 11, cursor: "pointer",
              fontFamily: "inherit", letterSpacing: "0.08em",
              transition: "all 0.2s",
            }}
          >+ New</button>
          </div>
        </div>

        {!archiveView && <>
        {/* Folder rail */}
        <div style={{
          borderBottom: `1px solid ${C.border}`,
          padding: "10px 12px",
        }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
            <span style={{ color: C.goldMuted, fontSize: 10, letterSpacing: "0.1em", textTransform: "uppercase" }}>
              Folders
            </span>
            <span
              onClick={() => setCreatingFolder(v => !v)}
              style={{ color: C.goldMuted, fontSize: 14, cursor: "pointer" }}
              title="New folder"
            >+</span>
          </div>
          {creatingFolder && (
            <div style={{ display: "flex", gap: 6, marginBottom: 6 }}>
              <input
                value={newFolderName}
                onChange={e => setNewFolderName(e.target.value)}
                onKeyDown={e => e.key === "Enter" && createFolder()}
                autoFocus
                placeholder="Folder name…"
                style={{
                  flex: 1, padding: "4px 8px",
                  background: "rgba(255,255,255,0.03)",
                  border: `1px solid ${C.border}`, borderRadius: 3,
                  color: C.text, fontSize: 12, fontFamily: "inherit", outline: "none",
                }}
              />
            </div>
          )}
          <FolderPill
            label="All Entries"
            count={null}
            active={activeFolderId === null}
            onClick={() => selectFolder(null)}
          />
          {folders.map(f => (
            <FolderPill
              key={f.id}
              label={f.name}
              count={f.entry_count}
              active={activeFolderId === f.id}
              editable
              onClick={() => selectFolder(f.id)}
              onRename={name => renameFolder(f.id, name)}
              onDelete={() => deleteFolderHandler(f.id)}
            />
          ))}
        </div>

        <SuggestionStrip
          suggestions={suggestions}
          onAccept={acceptSuggestion}
          onDismiss={dismissSuggestion}
        />
        </>}

        <div style={{ padding: "10px 12px", borderBottom: `1px solid ${C.border}`, position: "relative" }}>
          <Search size={15} style={{ position: "absolute", left: 22, top: 21, color: C.textMuted }} />
          <input
            value={searchQuery}
            onChange={event => setSearchQuery(event.target.value)}
            placeholder={archiveView ? "Search archived entries…" : "Search your journal…"}
            aria-label="Search journal entries"
            style={{
              width: "100%", boxSizing: "border-box", padding: "9px 10px 9px 32px",
              border: `1px solid ${C.border}`, borderRadius: 5,
              background: "rgba(255,255,255,0.025)", color: C.text,
              fontSize: 12, outline: "none",
            }}
          />
        </div>

        {/* List */}
        <div style={{ flex: 1, overflowY: "auto" }}>
          {(searchLoading || (archiveView ? archiveLoading : (loading || folderLoading))) ? (
            <div style={{ padding: "24px 16px", color: C.textMuted, fontSize: 13, textAlign: "center" }}>
              Loading…
            </div>
          ) : searchedEntries.length === 0 ? (
            <div style={{ padding: "24px 16px", color: C.textMuted, fontSize: 13, textAlign: "center", lineHeight: 1.6 }}>
              {searchQuery ? "No matching entries." : archiveView ? "Your archive is empty." : activeFolderId === null ? <>No entries yet.<br />Write your first one.</> : "No entries in this folder yet."}
            </div>
          ) : (
            displayGroups.map(group => (
              <section key={group.title}>
                <div style={{
                  padding: "12px 16px 6px", color: C.textMuted,
                  fontSize: 10, letterSpacing: "0.12em", textTransform: "uppercase",
                }}>{group.title}</div>
                {group.entries.map(entry => (
                  <EntryItem
                    key={entry.id}
                    entry={entry}
                    isActive={entry.id === activeId}
                    archivedView={archiveView}
                    onClick={() => openEntry(entry)}
                    onRename={() => {
                      setRenameTarget(entry);
                      setRenameTitle(entry.title || "");
                      setRenameError("");
                    }}
                    onDelete={() => deleteEntry(entry.id)}
                    onTogglePin={() => toggleEntryPin(entry)}
                    onArchive={() => archiveEntry(entry)}
                    onRestore={() => restoreEntry(entry)}
                  />
                ))}
              </section>
            ))
          )}
        </div>
      </div>

              </div>
            )}
          </div>
        </header>


        {/* Toolbar */}
        <div className="tb-journal-toolbar" style={{
          padding: isMobile ? "10px 16px" : "10px 28px",
          borderBottom: `1px solid ${C.border}`,
          display: "flex", alignItems: "center", gap: 10,
          background: "rgba(14,13,10,0.4)",
        }}>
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
              <select
                onChange={async e => {
                  const fid = e.target.value === "__none__" || !e.target.value ? null : e.target.value;
                  const response = await authFetch(`${API}/folders/entries/${activeEntry.id}/move`, {
                    method: "PUT",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ target_folder_id: fid }),
                  });
                  if (response.ok) {
                    await loadFolders();
                    if (activeFolderId !== null) await selectFolder(activeFolderId);
                    await loadEntries();
                  }
                  e.target.value = "";
                }}
                defaultValue=""
                style={{
                  padding: "5px 10px", background: "rgba(14,13,10,0.8)",
                  border: `1px solid ${C.border}`, borderRadius: 3,
                  color: C.goldMuted, fontSize: 11, cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                <option value="" disabled>Move to folder…</option>
                <option value="__unfiled__" disabled> </option>
                <option value="__none__">Unfiled</option>
                {folders.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
              <button
                className="tb-btn"
                onClick={() => deleteEntry(activeEntry.id)}
                disabled={deleting}
                style={{
                  padding: "5px 12px", background: "none",
                  border: `1px solid ${C.border}`, borderRadius: 3,
                  color: "rgba(192,57,43,0.6)", fontSize: 11, cursor: "pointer",
                  fontFamily: "inherit", transition: "all 0.2s",
                }}
              >
                {deleting ? "Deleting…" : "Delete"}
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