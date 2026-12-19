import { useState, useEffect, useRef, useCallback } from "react";
import { authFetch } from "../auth/authService";
import { useIsMobile } from "../hooks/useIsMobile";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter,
  DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Search, ChevronDown, X, Pencil, FolderInput, Trash2, Users, Check } from "lucide-react";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuShortcut, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import EntryRow from "./journal/EntryRow";
import { C, fmtDate, groupJournalEntries } from "./journal/shared";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";

const css = `
  @keyframes tb-fade  { from { opacity:0; transform:translateY(8px); } to { opacity:1; transform:translateY(0); } }
  @keyframes tb-pulse { 0%,100% { opacity:0.4; } 50% { opacity:1; } }
  .tb-entry:hover { background: rgba(180,140,80,0.05) !important; }
  .tb-entry .tb-more { opacity: 0; transition: opacity 0.12s; }
  .tb-entry:hover .tb-more, .tb-entry:focus-within .tb-more, .tb-entry .tb-more[data-state="open"] { opacity: 1; }
  .tb-entry .tb-more:hover { background: rgba(200,169,110,0.12) !important; color: #c8a96e !important; }
  @media (hover: none) { .tb-entry .tb-more { opacity: 1; } }
  .tb-btn:hover   { border-color: rgba(200,169,110,0.6) !important; color: #c8a96e !important; }
  .tb-save:hover  { background: rgba(200,169,110,0.18) !important; }
  textarea.tb-area:focus { outline: none; border-color: rgba(180,140,80,0.4) !important; }
  .tb-journal-list { min-width: 0; }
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
    max-height:none; overflow:hidden; padding:0;
    border:1px solid rgba(180,140,80,.28); border-radius:14px;
    background:rgba(21,19,15,.985); color:#e8dcc8;
    box-shadow:0 24px 64px rgba(0,0,0,.58), 0 4px 14px rgba(0,0,0,.24);
    -webkit-backdrop-filter:blur(18px); backdrop-filter:blur(18px);
    transform-origin:var(--radix-popover-content-transform-origin, top left);
  }
  .tb-journal-title-menu[data-state="open"] { animation: tb-menu-enter 180ms cubic-bezier(0.16, 1, 0.3, 1) both; }
  .tb-journal-title-menu[data-state="closed"] { animation: tb-menu-exit 140ms cubic-bezier(0.4, 0, 1, 1) both; }
  @media (prefers-reduced-motion: reduce) { .tb-journal-title-menu { animation: none !important; } }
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
const PAGE_SIZE = 50;

function entryMatches(entry, query) {
  return [entry.title, entry.content, entry.excerpt, ...(entry.concepts || [])]
    .filter(Boolean).join(" ").toLowerCase().includes(query);
}

async function patchEntry(id, body) {
  try {
    const res = await authFetch(`${API}/entries/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return res.ok;
  } catch {
    return false;
  }
}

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
  const [entriesTotal, setEntriesTotal] = useState(0);
  const [archivedTotal, setArchivedTotal] = useState(0);
  const [searchResults, setSearchResults] = useState(null); // null = not searching
  const [searching, setSearching] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [openedEntry, setOpenedEntry] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [notice, setNotice] = useState(null); // { text, tone: "error" | "ok" }
  const hoveredEntryRef = useRef(null);
  const noticeTimer = useRef(null);
  const searchReq = useRef(0);
  const searchInputRef = useRef(null);

  const showNotice = useCallback((text, tone = "error") => {
    setNotice({ text, tone });
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 3500);
  }, []);
  useEffect(() => () => clearTimeout(noticeTimer.current), []);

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
  const loadEntries = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const res = await authFetch(`${API}/entries?limit=${PAGE_SIZE}`);
      if (res.ok) {
        const d = await res.json();
        setEntries(d.entries || []);
        setEntriesTotal(d.total ?? (d.entries || []).length);
      }
    } catch {
      // Offline — keep the current empty-list fallback.
    }
    finally { if (!silent) setLoading(false); }
  }, []);

  useEffect(() => { loadEntries(); }, [loadEntries]);

  const loadArchivedEntries = useCallback(async () => {
    setArchiveLoading(true);
    try {
      const res = await authFetch(`${API}/entries/archived?limit=${PAGE_SIZE}`);
      if (res.ok) {
        const data = await res.json();
        setArchivedEntries(data.entries || []);
        setArchivedTotal(data.total ?? (data.entries || []).length);
      }
    } catch {
      // Keep the existing archive results if temporarily offline.
    } finally {
      setArchiveLoading(false);
    }
  }, []);

  const startNew = useCallback(() => {
    setMode("new");
    setActiveId(null);
    setDraft("");
    setSaveResult(null);
    setOpenedEntry(null);
    setShowBrowsePanel(false);
  }, []);

  // Apply a change to one entry everywhere it may be cached in the UI.
  const patchLocalEntry = useCallback((id, fields) => {
    const fn = item => (item.id === id ? { ...item, ...fields } : item);
    setEntries(prev => prev.map(fn));
    setFolderEntries(prev => prev.map(fn));
    setArchivedEntries(prev => prev.map(fn));
    setSearchResults(prev => (prev ? prev.map(fn) : prev));
    setOpenedEntry(prev => (prev && prev.id === id ? { ...prev, ...fields } : prev));
  }, []);

  const dropLocalEntry = useCallback((id) => {
    const fn = list => list.filter(item => item.id !== id);
    setEntries(fn);
    setFolderEntries(fn);
    setArchivedEntries(fn);
    setSearchResults(prev => (prev ? fn(prev) : prev));
  }, []);

  // Pin / unpin updates instantly and rolls back if the request fails.
  const toggleEntryPin = useCallback(async (entry) => {
    const next = !entry.pinned;
    patchLocalEntry(entry.id, { pinned: next });
    if (!(await patchEntry(entry.id, { pinned: next }))) {
      patchLocalEntry(entry.id, { pinned: !next });
      showNotice("Couldn't update the pin. Try again.");
    }
  }, [patchLocalEntry, showNotice]);

  const archiveEntry = useCallback(async (entry) => {
    dropLocalEntry(entry.id);
    setEntriesTotal(n => Math.max(0, n - 1));
    if (activeId === entry.id) startNew();

    if (await patchEntry(entry.id, { archived: true })) {
      showNotice("Entry archived.", "ok");
      await loadFolders();
    } else {
      showNotice("Couldn't archive this entry. Try again.");
      await loadEntries({ silent: true });
      if (activeFolderId !== null) await selectFolder(activeFolderId);
    }
  }, [activeId, activeFolderId, dropLocalEntry, startNew, loadEntries, loadFolders, showNotice]);

  const restoreEntry = useCallback(async (entry) => {
    dropLocalEntry(entry.id);
    setArchivedTotal(n => Math.max(0, n - 1));

    if (await patchEntry(entry.id, { archived: false })) {
      showNotice("Entry restored.", "ok");
      await loadEntries({ silent: true });
      await loadFolders();
    } else {
      showNotice("Couldn't restore this entry. Try again.");
      await loadArchivedEntries();
    }
  }, [dropLocalEntry, loadEntries, loadFolders, loadArchivedEntries, showNotice]);

  const requestRename = useCallback((entry) => {
    setShowBrowsePanel(false);
    setRenameTarget(entry);
    setRenameTitle(entry.title || "");
    setRenameError("");
  }, []);

  const requestDelete = useCallback((entry) => {
    setShowBrowsePanel(false);
    setDeleteTarget(entry);
  }, []);

  async function copyEntryText(entry) {
    try {
      let text = entry.content;
      if (text == null) {
        const res = await authFetch(`${API}/entries/${entry.id}`);
        if (!res.ok) throw new Error("fetch failed");
        text = (await res.json()).content || "";
      }
      await navigator.clipboard.writeText(text);
      showNotice("Entry copied.", "ok");
    } catch {
      showNotice("Couldn't copy this entry.");
    }
  }

  async function moveEntryToFolder(entry, folderId) {
    try {
      const res = await authFetch(`${API}/folders/entries/${entry.id}/move`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target_folder_id: folderId }),
      });
      if (!res.ok) throw new Error("move failed");
      await loadFolders();
      if (activeFolderId !== null) await selectFolder(activeFolderId);
      const name = folders.find(f => f.id === folderId)?.name;
      showNotice(folderId ? `Moved to ${name || "folder"}.` : "Moved out of its folder.", "ok");
    } catch {
      showNotice("Couldn't move this entry. Try again.");
    }
  }

  async function loadMore() {
    if (loadingMore) return;
    const archived = archiveView;
    const loaded = archived ? archivedEntries.length : entries.length;
    setLoadingMore(true);
    try {
      const res = await authFetch(
        `${API}/entries${archived ? "/archived" : ""}?limit=${PAGE_SIZE}&offset=${loaded}`
      );
      if (!res.ok) throw new Error("load more failed");
      const d = await res.json();
      const merge = prev => {
        const seen = new Set(prev.map(e => e.id));
        return [...prev, ...(d.entries || []).filter(e => !seen.has(e.id))];
      };
      if (archived) { setArchivedEntries(merge); setArchivedTotal(d.total ?? 0); }
      else { setEntries(merge); setEntriesTotal(d.total ?? 0); }
    } catch {
      showNotice("Couldn't load more entries.");
    } finally {
      setLoadingMore(false);
    }
  }

  // Server-side search (title, full text and concepts) — not limited to the loaded page.
  // In a folder, the folder's entries are already fully loaded and are filtered locally.
  useEffect(() => {
    const q = searchQuery.trim();
    const folderMode = activeFolderId !== null && !archiveView;
    const reqId = ++searchReq.current;
    if (!q || folderMode) {
      setSearchResults(null);
      setSearching(false);
      return undefined;
    }
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const res = await authFetch(
          `${API}/entries${archiveView ? "/archived" : ""}?limit=${PAGE_SIZE}&q=${encodeURIComponent(q)}`
        );
        if (reqId !== searchReq.current) return;
        if (res.ok) {
          const d = await res.json();
          // Older backends ignore `q` (no echo in the response); filter what came back instead
          // of showing unrelated entries.
          setSearchResults(
            "q" in d ? (d.entries || []) : (d.entries || []).filter(e => entryMatches(e, q.toLowerCase()))
          );
        }
      } catch {
        if (reqId === searchReq.current) showNotice("Search failed. Check your connection.");
      } finally {
        if (reqId === searchReq.current) setSearching(false);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery, activeFolderId, archiveView, showNotice]);

  // Word count
  useEffect(() => {
    setWordCount(draft.trim().split(/\s+/).filter(Boolean).length);
  }, [draft]);

  // Auto-focus textarea on new mode
  useEffect(() => {
    if (mode === "new" && textareaRef.current) textareaRef.current.focus();
  }, [mode]);


  const [openEntryLoading, setOpenEntryLoading] = useState(false);
  const [workspaces, setWorkspaces]         = useState(null); // null = not loaded yet
  const [publishedTo, setPublishedTo]       = useState({});   // { entry_id: workspace_id | null }
  const [publishStatus, setPublishStatus]   = useState("");   // feedback label
  const [showPublish, setShowPublish]       = useState(false);

  async function openEntry(entry) {
    setMode("view");
    setActiveId(entry.id);
    setOpenedEntry(entry);
    setSaveResult(null);
    setShowBrowsePanel(false);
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
    setDeleting(true);
    try {
      const response = await authFetch(`${API}/entries/${id}`, { method: "DELETE" });
      if (!response.ok) {
        showNotice("Couldn't delete this entry. Try again.");
        return;
      }
      dropLocalEntry(id);
      if (archiveView) setArchivedTotal(n => Math.max(0, n - 1));
      else setEntriesTotal(n => Math.max(0, n - 1));
      await loadEntries({ silent: true });
      await loadFolders();
      if (activeFolderId !== null) await selectFolder(activeFolderId);
      if (id === activeId) startNew();
      showNotice("Entry deleted.", "ok");
    } catch {
      showNotice("Couldn't delete this entry. Check your connection.");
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

      patchLocalEntry(renameTarget.id, { title });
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

  // Keyboard shortcuts: P pin, R rename, A archive / restore.
  // They act on the entry under the pointer while the journal browser is open,
  // otherwise on the entry that's open in the editor. Typing and open menus/dialogs are ignored.
  useEffect(() => {
    function handleJournalShortcut(event) {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const key = event.key.toLowerCase();
      if (key !== "p" && key !== "r" && key !== "a") return;

      const target = event.target;
      if (target instanceof HTMLElement) {
        if (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
        if (target.closest('[role="menu"], [role="alertdialog"]')) return;
        const dialog = target.closest('[role="dialog"]');
        if (dialog && !dialog.classList.contains("tb-journal-title-menu")) return;
      }

      const id = (showBrowsePanel && hoveredEntryRef.current) || activeId;
      if (!id) return;
      const selected = [...entries, ...folderEntries, ...archivedEntries, ...(searchResults || [])]
        .find(item => item.id === id) || (openedEntry?.id === id ? openedEntry : null);
      if (!selected) return;

      if (selected.archived) {
        if (key === "a") { event.preventDefault(); restoreEntry(selected); }
        return;
      }
      event.preventDefault();
      if (key === "p") toggleEntryPin(selected);
      else if (key === "a") archiveEntry(selected);
      else requestRename(selected);
    }

    window.addEventListener("keydown", handleJournalShortcut);
    return () => window.removeEventListener("keydown", handleJournalShortcut);
  }, [
    showBrowsePanel, activeId, entries, folderEntries, archivedEntries, searchResults, openedEntry,
    toggleEntryPin, archiveEntry, restoreEntry, requestRename,
  ]);

  const query = searchQuery.trim().toLowerCase();
  const folderMode = activeFolderId !== null && !archiveView;
  const matchesQuery = entry => entryMatches(entry, query);

  let shownEntries;
  if (folderMode) shownEntries = query ? folderEntries.filter(matchesQuery) : folderEntries;
  else if (query) shownEntries = searchResults || [];
  else shownEntries = archiveView ? archivedEntries : entries;

  const displayGroups = archiveView || (query && !folderMode)
    ? [{ title: query ? "Results" : "Archived", entries: shownEntries }]
    : groupJournalEntries(shownEntries);

  const canLoadMore = !query && !folderMode &&
    (archiveView ? archivedEntries.length < archivedTotal : entries.length < entriesTotal);

  const activeEntry = [...entries, ...folderEntries, ...archivedEntries, ...(searchResults || [])]
    .find(e => e.id === activeId) || (openedEntry?.id === activeId ? openedEntry : undefined);

  const headerCount = query
    ? `${shownEntries.length} ${shownEntries.length === 1 ? "result" : "results"}`
    : archiveView
      ? `${archivedTotal || archivedEntries.length} archived`
      : folderMode
        ? `${folderEntries.length} ${folderEntries.length === 1 ? "entry" : "entries"}`
        : `${entriesTotal || entries.length} ${(entriesTotal || entries.length) === 1 ? "entry" : "entries"}`;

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
          flexShrink: 0,
        }}>
          <Popover
            open={showBrowsePanel}
            onOpenChange={(open) => {
              setShowBrowsePanel(open);
              if (!open) hoveredEntryRef.current = null;
            }}
          >
            <PopoverTrigger asChild>
              <button type="button" className="tb-journal-title-trigger"
                aria-label="Open journal navigation">
                <span>{archiveView ? "Archived entries" : activeEntry?.title || "New entry"}</span>
                <ChevronDown size={16} />
              </button>
            </PopoverTrigger>
            <PopoverContent
              align="start"
              sideOffset={8}
              className="tb-journal-title-menu"
              aria-label="Browse journal entries"
              style={{ width: "min(440px, calc(100vw - 24px))", maxWidth: "calc(100vw - 24px)", padding: 0 }}
              onOpenAutoFocus={(event) => {
                // Keep focus on the panel itself (not the search box) so P / R / A work on the hovered entry.
                event.preventDefault();
                event.currentTarget.focus();
              }}
            >
              <div style={{ padding: "14px 16px 10px", borderBottom: "1px solid rgba(180,140,80,0.12)", color: "rgba(200,169,110,0.55)", fontSize: 11, letterSpacing: "0.1em", textTransform: "uppercase" }}>
                Browse your journal
              </div>
              <div className="tb-journal-list" style={{
        width: "100%", height: "min(62vh, 560px)", flexShrink: 0,
        display: "flex", flexDirection: "column",
      }}>
        {/* Header */}
        <div style={{
          padding: "14px 16px",
          borderBottom: `1px solid ${C.border}`,
          display: "flex", alignItems: "center", justifyContent: "space-between",
        }}>
          <span style={{ color: C.goldMuted, fontSize: 11, letterSpacing: "0.12em", textTransform: "uppercase" }}>
            {headerCount}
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

        <div style={{ padding: "10px 12px", borderBottom: `1px solid ${C.border}`, position: "relative" }}>
          <Search size={15} style={{ position: "absolute", left: 22, top: 20, color: C.textMuted, pointerEvents: "none" }} />
          <Input
            ref={searchInputRef}
            value={searchQuery}
            onChange={event => setSearchQuery(event.target.value)}
            onKeyDown={event => { if (event.key === "Escape" && searchQuery) { event.stopPropagation(); setSearchQuery(""); } }}
            placeholder="Search your journal…"
            aria-label="Search journal entries"
            className="h-9 border-[#393328] bg-white/[0.025] pl-8 pr-8 text-xs text-[#e8dcc8] placeholder:text-[#e8dcc8]/40"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => { setSearchQuery(""); searchInputRef.current?.focus(); }}
              aria-label="Clear search"
              style={{ position: "absolute", right: 20, top: 18, display: "grid", placeItems: "center", background: "none", border: "none", color: C.textMuted, cursor: "pointer", padding: 0 }}
            >
              <X size={14} />
            </button>
          )}
        </div>

        {/* List */}
        <div style={{ flex: 1, overflowY: "auto" }}>
          {(archiveView ? archiveLoading : (loading || folderLoading)) || (!!query && !folderMode && searching && searchResults === null) ? (
            <div style={{ padding: "24px 16px", color: C.textMuted, fontSize: 13, textAlign: "center" }}>
              {query ? "Searching…" : "Loading…"}
            </div>
          ) : shownEntries.length === 0 ? (
            <div style={{ padding: "24px 16px", color: C.textMuted, fontSize: 13, textAlign: "center", lineHeight: 1.6 }}>
              {query ? "No matching entries." : archiveView ? "Your archive is empty." : activeFolderId === null ? <>No entries yet.<br />Write your first one.</> : "No entries in this folder yet."}
            </div>
          ) : (
            <>
              {displayGroups.map(group => (
                <section key={group.title}>
                  <div style={{
                    padding: "12px 16px 6px", color: C.textMuted,
                    fontSize: 10, letterSpacing: "0.12em", textTransform: "uppercase",
                  }}>{group.title}</div>
                  {group.entries.map(entry => (
                    <EntryRow
                      key={entry.id}
                      entry={entry}
                      isActive={entry.id === activeId}
                      archivedView={archiveView}
                      folders={folders}
                      onHover={(id) => { hoveredEntryRef.current = id; }}
                      onOpen={() => openEntry(entry)}
                      onTogglePin={() => toggleEntryPin(entry)}
                      onRename={() => requestRename(entry)}
                      onCopy={() => copyEntryText(entry)}
                      onMove={(folderId) => moveEntryToFolder(entry, folderId)}
                      onArchive={() => archiveEntry(entry)}
                      onRestore={() => restoreEntry(entry)}
                      onDelete={() => requestDelete(entry)}
                    />
                  ))}
                </section>
              ))}
              {canLoadMore && (
                <div style={{ padding: "12px 16px" }}>
                  <Button type="button" variant="outline" size="sm" className="w-full" onClick={loadMore} disabled={loadingMore}>
                    {loadingMore ? "Loading…" : "Load more"}
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

            </PopoverContent>
          </Popover>
        </header>


        {/* Toolbar */}
        <div className="tb-journal-toolbar" style={{
          padding: isMobile ? "2px 12px 10px" : "2px 24px 10px",
          display: "flex", alignItems: "center", gap: 10,
        }}>
          {mode === "view" && activeEntry ? (
            <>
              <span style={{ color: C.goldMuted, fontSize: 12, flex: 1, minWidth: 0, paddingLeft: 12 }}>
                {fmtDate(activeEntry.created_at, { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
              </span>
              <div style={{ display: "flex", alignItems: "center", gap: 2, flexShrink: 0 }}>
                <Button type="button" variant="ghost" className="tb-ghost-action" onClick={() => setMode("new")}>
                  <Pencil aria-hidden="true" /><span className="tb-ghost-label">Edit</span>
                </Button>

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button type="button" variant="ghost" className="tb-ghost-action" aria-label="Move to folder">
                      <FolderInput aria-hidden="true" /><span className="tb-ghost-label">Folder</span>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" sideOffset={6} className="tb-menu-surface w-60">
                    <DropdownMenuLabel className="tb-menu-head normal-case tracking-normal">
                      <div className="tb-menu-head-title">Move to folder</div>
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator className="tb-menu-sep" />
                    <DropdownMenuItem className="tb-menu-row" onSelect={() => moveEntryToFolder(activeEntry, null)}>
                      Unfiled
                    </DropdownMenuItem>
                    {folders.map(f => (
                      <DropdownMenuItem key={f.id} className="tb-menu-row" onSelect={() => moveEntryToFolder(activeEntry, f.id)}>
                        <span className="truncate">{f.name}</span>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>

                {/* Publish to team */}
                {workspaces && workspaces.length > 0 && (
                  <DropdownMenu open={showPublish} onOpenChange={setShowPublish}>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button" variant="ghost" className="tb-ghost-action"
                        data-active={publishedTo[activeEntry?.id] ? "true" : "false"}
                        aria-label="Share to team"
                      >
                        {publishedTo[activeEntry?.id] ? <Check aria-hidden="true" /> : <Users aria-hidden="true" />}
                        <span className="tb-ghost-label">{publishedTo[activeEntry?.id] ? "Shared" : "Share"}</span>
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" sideOffset={6} className="tb-menu-surface w-64">
                      <DropdownMenuLabel className="tb-menu-head normal-case tracking-normal">
                        <div className="tb-menu-head-title">Publish to workspace</div>
                      </DropdownMenuLabel>
                      <DropdownMenuSeparator className="tb-menu-sep" />
                      {workspaces.map(ws => {
                        const isPublished = publishedTo[activeEntry?.id] === ws.id;
                        return (
                          <DropdownMenuItem key={ws.id} className="tb-menu-row" onSelect={() => handlePublish(ws.id)}>
                            {isPublished ? <Check aria-hidden="true" /> : <Users aria-hidden="true" />}
                            <span className="truncate">{ws.name}</span>
                            {isPublished && <DropdownMenuShortcut className="tb-menu-hint">Unpublish</DropdownMenuShortcut>}
                          </DropdownMenuItem>
                        );
                      })}
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}

                <Button
                  type="button" variant="ghost" className="tb-ghost-action" data-tone="danger"
                  onClick={() => requestDelete(activeEntry)} disabled={deleting} aria-label="Delete entry"
                >
                  <Trash2 aria-hidden="true" /><span className="tb-ghost-label">{deleting ? "Deleting…" : "Delete"}</span>
                </Button>
              </div>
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
        <DialogContent className="tb-dialog-surface gap-5 p-6 sm:max-w-md">
          <DialogHeader className="gap-1.5">
            <DialogTitle className="text-lg font-medium leading-snug">Rename journal entry</DialogTitle>
            <DialogDescription>
              Give this entry a short title. Its original writing will remain unchanged.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={saveEntryRename} className="grid gap-5">
            <div className="grid gap-2">
              <div className="flex items-baseline justify-between text-[11px] tracking-wide" style={{ color: "rgba(200,169,110,0.55)" }}>
                <label htmlFor="tb-rename-title" className="uppercase tracking-[0.1em]">Title</label>
                <span aria-hidden="true">{renameTitle.length}/80</span>
              </div>
              <Input
                id="tb-rename-title"
                autoFocus
                maxLength={80}
                value={renameTitle}
                onChange={(e) => setRenameTitle(e.target.value)}
                onFocus={(e) => e.target.select()}
                placeholder="Entry title"
                aria-label="Journal entry title"
                className="tb-dialog-input px-3.5"
              />
              {renameError && <p className="text-sm" style={{ color: "#e07070" }}>{renameError}</p>}
            </div>
            <DialogFooter className="-mx-6 -mb-6 px-6 py-4">
              <Button
                type="button"
                variant="ghost"
                className="h-9 px-4"
                disabled={renaming}
                onClick={() => setRenameTarget(null)}
              >
                Cancel
              </Button>
              <Button type="submit" className="h-9 px-4" disabled={renaming || !renameTitle.trim()}>
                {renaming ? "Saving…" : "Save changes"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={!!deleteTarget}
        onOpenChange={(open) => { if (!open && !deleting) setDeleteTarget(null); }}
      >
        <AlertDialogContent className="tb-dialog-surface gap-5 p-6 sm:max-w-md">
          <AlertDialogHeader className="gap-1.5">
            <AlertDialogTitle className="text-lg font-medium leading-snug">Delete this entry?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget?.title ? `“${deleteTarget.title}” will be` : "This entry will be"} permanently deleted along with its extracted concepts. This can't be undone. To keep it but hide it, archive it instead.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="-mx-6 -mb-6 px-6 py-4">
            <AlertDialogCancel variant="ghost" className="h-9 px-4" disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              className="h-9 px-4"
              disabled={deleting}
              onClick={async (event) => {
                event.preventDefault();
                const target = deleteTarget;
                await deleteEntry(target.id);
                setDeleteTarget(null);
              }}
            >
              {deleting ? "Deleting…" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="tb-toast"
          style={{
            position: "fixed", bottom: 24, left: "50%", translate: "-50% 0", zIndex: 2000,
            display: "flex", alignItems: "center", gap: 10,
            padding: "11px 16px", borderRadius: 12, fontSize: 13,
            background: "rgba(21,19,15,0.985)", color: notice.tone === "ok" ? C.text : "#e07070",
            border: `1px solid ${notice.tone === "ok" ? "rgba(180,140,80,0.28)" : "rgba(224,112,112,0.4)"}`,
            boxShadow: "0 24px 64px rgba(0,0,0,0.58), 0 4px 14px rgba(0,0,0,0.24)",
            WebkitBackdropFilter: "blur(18px)", backdropFilter: "blur(18px)",
          }}
        >
          <span aria-hidden="true" style={{ color: notice.tone === "ok" ? C.gold : "#e07070" }}>
            {notice.tone === "ok" ? "✦" : "!"}
          </span>
          {notice.text}
        </div>
      )}
    </div>
  );
}
