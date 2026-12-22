import { useState, useEffect, useCallback } from "react";
import { authFetch } from "../auth/authService";
import SplitPane from "../components/SplitPane";
import { useIsMobile } from "../hooks/useIsMobile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";

async function readError(res, fallback) {
  const d = await res.json().catch(() => ({}));
  return typeof d.detail === "string" ? d.detail : d.detail?.message || fallback;
}

// ── Create Workspace Modal ────────────────────────────────────────────────────
function CreateWorkspaceModal({ onCreated, onClose }) {
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");

  async function handleCreate() {
    if (!name.trim()) return;
    setLoading(true); setErr("");
    const res = await authFetch(`${API}/teams`, {
      method: "POST",
      body: JSON.stringify({ name: name.trim() }),
    });
    setLoading(false);
    if (res.ok) { const d = await res.json(); onCreated(d); }
    else {
      const d = await res.json();
      const reason = d.detail?.reason || "";
      if (res.status === 402 && reason === "team_required") {
        setErr("Team Workspaces require the Team plan ($29/seat/month). Upgrade from Settings → Billing.");
      } else {
        const det = d.detail;
        setErr(typeof det === "string" ? det : det?.message || "Failed to create workspace");
      }
    }
  }

  return (
    <div className="tb-workspace-modal-overlay" style={{ position:"fixed", inset:0, background:"color-mix(in srgb, var(--background) 80%, transparent)", display:"flex", alignItems:"center", justifyContent:"center", zIndex:1000 }}>
      <div className="tb-workspace-modal" style={{ background:"var(--popover)", border:"1px solid var(--border)", borderRadius:12, padding:32, width:400, maxWidth:"90vw" }}>
        <h2 style={{ margin:"0 0 20px", fontSize:18, color:"var(--foreground)" }}>Create Workspace</h2>
        <Input
          value={name} onChange={e => setName(e.target.value)}
          placeholder="e.g. Engineering Team, Research Group"
          onKeyDown={e => e.key === "Enter" && handleCreate()}
          className="h-11 rounded-input border-input bg-background px-3.5 text-base text-foreground placeholder:text-placeholder focus-visible:border-ring focus-visible:ring-0"
          autoFocus
        />
        {err && <div style={{ color:"var(--destructive)", fontSize:13, marginTop:8 }}>{err}</div>}
        <div style={{ display:"flex", gap:10, marginTop:20, justifyContent:"flex-end" }}>
          <Button type="button" variant="outline" onClick={onClose} className="h-11 border-input bg-transparent px-5 text-muted-foreground hover:bg-accent hover:text-foreground">Cancel</Button>
          <Button type="button" onClick={handleCreate} disabled={loading || !name.trim()} className="h-11 border-transparent bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary/90">
            {loading ? "Creating…" : "Create"}
          </Button>
        </div>
      </div>
    </div>
  );
}

// ── Invite Modal ──────────────────────────────────────────────────────────────
function InviteModal({ workspaceId, onClose }) {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [err, setErr] = useState("");

  async function handleInvite() {
    if (!email.trim()) return;
    setLoading(true); setErr(""); setResult(null);
    const res = await authFetch(`${API}/teams/${workspaceId}/invite`, {
      method: "POST",
      body: JSON.stringify({ email: email.trim() }),
    });
    setLoading(false);
    if (res.ok) { const d = await res.json(); setResult(d); }
    else { const d = await res.json(); const det = d.detail; setErr(typeof det === "string" ? det : det?.message || "Failed to send invite"); }
  }

  return (
    <div className="tb-workspace-modal-overlay" style={{ position:"fixed", inset:0, background:"color-mix(in srgb, var(--background) 80%, transparent)", display:"flex", alignItems:"center", justifyContent:"center", zIndex:1000 }}>
      <div className="tb-workspace-modal" style={{ background:"var(--popover)", border:"1px solid var(--border)", borderRadius:12, padding:32, width:420, maxWidth:"90vw" }}>
        <h2 style={{ margin:"0 0 20px", fontSize:18, color:"var(--foreground)" }}>Invite Member</h2>
        {!result ? (
          <>
            <Input
              value={email} onChange={e => setEmail(e.target.value)} type="email"
              placeholder="colleague@company.com"
              onKeyDown={e => e.key === "Enter" && handleInvite()}
              className="h-11 rounded-input border-input bg-background px-3.5 text-base text-foreground placeholder:text-placeholder focus-visible:border-ring focus-visible:ring-0"
              autoFocus
            />
            {err && <div style={{ color:"var(--destructive)", fontSize:13, marginTop:8 }}>{err}</div>}
            <div style={{ display:"flex", gap:10, marginTop:20, justifyContent:"flex-end" }}>
              <Button type="button" variant="outline" onClick={onClose} className="h-11 border-input bg-transparent px-5 text-muted-foreground hover:bg-accent hover:text-foreground">Cancel</Button>
              <Button type="button" onClick={handleInvite} disabled={loading || !email.trim()} className="h-11 border-transparent bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary/90">
                {loading ? "Sending…" : "Send Invite"}
              </Button>
            </div>
          </>
        ) : (
          <>
            <p style={{ color:"var(--success)", fontSize:14, margin:"0 0 12px" }}>✓ Invite sent to {email}</p>
            <p style={{ color:"var(--muted-foreground)", fontSize:12, margin:"0 0 16px" }}>They'll receive an email with a join link. You can also share this link directly:</p>
            <div style={{ background:"var(--card)", border:"1px solid var(--border)", borderRadius:8, padding:"10px 14px", fontSize:11, color:"var(--primary)", wordBreak:"break-all", userSelect:"all" }}>
              {`${window.location.origin}/join-team?token=${result.invite_token}&workspace_id=${workspaceId}`}
            </div>
            <div style={{ marginTop:20, textAlign:"right" }}>
              <Button type="button" onClick={onClose} className="h-11 border-transparent bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary/90">Done</Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ── Shared Entries ────────────────────────────────────────────────────────────
function TeamEntries({ workspaceId, locked }) {
  const [entries, setEntries] = useState(null);
  const [draft, setDraft]     = useState("");
  const [busy, setBusy]       = useState(false);
  const [err, setErr]         = useState("");
  const url = `${API}/teams/${workspaceId}/entries`;

  const load = useCallback(async () => {
    try {
      const res = await authFetch(url);
      if (!res.ok) throw new Error(await readError(res, "Could not load shared entries"));
      setEntries(await res.json());
    } catch (e) {
      setEntries([]);
      setErr(e.message);
    }
  }, [url]);

  useEffect(() => { load(); }, [load]);

  async function share() {
    if (!draft.trim() || busy) return;
    setBusy(true); setErr("");
    try {
      const res = await authFetch(url, { method: "POST", body: JSON.stringify({ content: draft }) });
      if (!res.ok) throw new Error(await readError(res, "Could not share your entry"));
      setDraft("");
      await load();
    } catch (e) { setErr(e.message); }
    setBusy(false);
  }

  async function withdraw(id) {
    setErr("");
    const res = await authFetch(`${API}/entries/${id}/publish?workspace_id=${workspaceId}`, { method: "DELETE" });
    if (res.ok) await load();
    else setErr(await readError(res, "Could not remove the entry"));
  }

  const box = { background:"var(--card)", border:"1px solid var(--border)", borderRadius:10, padding:16, marginBottom:12 };

  return (
    <div>
      {!locked && (
        <div style={box}>
          <textarea
            value={draft} onChange={e => setDraft(e.target.value)} rows={4} maxLength={10000}
            placeholder="Write something for this workspace. Everyone in it can read it."
            style={{ width:"100%", boxSizing:"border-box", background:"transparent", border:"none", outline:"none", resize:"vertical", color:"var(--foreground)", fontSize:14, fontFamily:"inherit" }}
          />
          <div style={{ display:"flex", justifyContent:"flex-end" }}>
            <button onClick={share} disabled={busy || !draft.trim()} style={{ padding:"8px 18px", background:"var(--primary)", border:"none", borderRadius:8, color:"var(--primary-foreground)", fontSize:12, fontWeight:600, cursor:"pointer", opacity: busy || !draft.trim() ? 0.6 : 1 }}>
              {busy ? "Sharing…" : "Share with workspace"}
            </button>
          </div>
        </div>
      )}
      {err && <div role="alert" style={{ color:"var(--destructive)", fontSize:13, marginBottom:12 }}>{err}</div>}
      {entries === null && <div style={{ color:"var(--muted-foreground)", fontSize:13 }}>Loading…</div>}
      {entries?.length === 0 && !err && <div style={{ color:"var(--muted-foreground)", fontSize:13 }}>Nothing shared yet.</div>}
      {entries?.map(e => (
        <div key={e.id} style={box}>
          <div style={{ display:"flex", justifyContent:"space-between", gap:12, fontSize:12, color:"var(--muted-foreground)", marginBottom:8 }}>
            <span>{e.author}{e.shared_at ? ` · ${new Date(e.shared_at).toLocaleDateString()}` : ""}</span>
            {e.mine && <button onClick={() => withdraw(e.id)} style={{ background:"none", border:"none", color:"var(--muted-foreground)", cursor:"pointer", fontSize:12 }}>Remove from workspace</button>}
          </div>
          <div style={{ color:"var(--foreground)", fontSize:14, lineHeight:1.6, whiteSpace:"pre-wrap" }}>{e.content}</div>
        </div>
      ))}
    </div>
  );
}

// ── Log Decision Modal ────────────────────────────────────────────────────────
const DECISION_FIELDS = [
  ["title", "What was decided?", "Move pricing to annual plans", true, 200],
  ["rationale", "Why?", "What led to this decision", true, 4000],
  ["alternatives", "What else was considered? (optional)", "Other options on the table", false, 4000],
  ["outcome", "Expected outcome (optional)", "What changes because of this", false, 4000],
];

function LogDecisionModal({ workspaceId, onSaved, onClose }) {
  const [form, setForm] = useState({ title: "", rationale: "", alternatives: "", outcome: "" });
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const ready = form.title.trim() && form.rationale.trim();
  const field = { width:"100%", padding:"10px 14px", background:"var(--card)", border:"1px solid var(--input)", borderRadius:8, color:"var(--foreground)", fontSize:14, boxSizing:"border-box", fontFamily:"inherit", marginTop:6 };

  async function handleSave() {
    if (!ready || loading) return;
    setLoading(true); setErr("");
    try {
      const res = await authFetch(`${API}/teams/${workspaceId}/decisions`, {
        method: "POST",
        body: JSON.stringify(form),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(typeof d.detail === "string" ? d.detail : "Could not save the decision");
      }
      await onSaved();
    } catch (e) {
      setErr(e.message);
      setLoading(false);
    }
  }

  return (
    <div className="tb-workspace-modal-overlay" style={{ position:"fixed", inset:0, background:"color-mix(in srgb, var(--background) 80%, transparent)", display:"flex", alignItems:"center", justifyContent:"center", zIndex:1000 }}>
      <div className="tb-workspace-modal tb-workspace-modal-wide" style={{ background:"var(--popover)", border:"1px solid var(--border)", borderRadius:12, padding:28, width:520, maxWidth:"90vw", maxHeight:"90vh", overflowY:"auto", boxSizing:"border-box" }}>
        <h2 style={{ margin:"0 0 18px", fontSize:18, color:"var(--foreground)" }}>Log a decision</h2>
        {DECISION_FIELDS.map(([key, label, placeholder, required, max], i) => {
          const Input = key === "title" ? "input" : "textarea";
          return (
            <label key={key} style={{ display:"block", fontSize:12, color:"var(--muted-foreground)", marginBottom:14 }}>
              {label}
              <Input
                value={form[key]} placeholder={placeholder} required={required} maxLength={max}
                rows={key === "title" ? undefined : 3} autoFocus={i === 0}
                onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))}
                style={{ ...field, resize: key === "title" ? undefined : "vertical" }}
              />
            </label>
          );
        })}
        {err && <div style={{ color:"var(--destructive)", fontSize:13 }}>{err}</div>}
        <div style={{ display:"flex", gap:10, marginTop:16, justifyContent:"flex-end" }}>
          <button onClick={onClose} style={{ padding:"8px 18px", background:"none", border:"1px solid var(--input)", borderRadius:8, color:"var(--muted-foreground)", cursor:"pointer", fontSize:13 }}>Cancel</button>
          <button onClick={handleSave} disabled={!ready || loading} style={{ padding:"8px 18px", background:"var(--primary)", border:"none", borderRadius:8, color:"var(--primary-foreground)", cursor:"pointer", fontSize:13, fontWeight:600, opacity: !ready || loading ? 0.6 : 1 }}>
            {loading ? "Saving…" : "Save decision"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Decision Card ─────────────────────────────────────────────────────────────
function DecisionCard({ d }) {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ border:"1px solid var(--border)", borderRadius:10, padding:"14px 18px", marginBottom:10, cursor:"pointer" }} onClick={() => setOpen(o => !o)}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start" }}>
        <div>
          <div style={{ fontSize:13, color:"var(--foreground)", fontWeight:600, marginBottom:4 }}>{d.title}</div>
          <div style={{ fontSize:11, color:"var(--muted-foreground)" }}>
            {d.author_name || "Unknown"} · {d.source === "github_pr" ? "GitHub PR" : d.source === "manual" ? "Logged by hand" : d.source} · {d.created_at ? new Date(d.created_at).toLocaleDateString() : ""}
          </div>
        </div>
        <span style={{ color:"var(--muted-foreground)", fontSize:12 }}>{open ? "▲" : "▼"}</span>
      </div>
      {open && (
        <div style={{ marginTop:14, borderTop:"1px solid var(--border)", paddingTop:14 }}>
          <Label>Rationale</Label>
          <p style={{ margin:"4px 0 12px", fontSize:13, color:"var(--foreground)", lineHeight:1.6 }}>{d.rationale}</p>
          <Label>Alternatives considered</Label>
          <p style={{ margin:"4px 0 12px", fontSize:13, color:"var(--foreground)", lineHeight:1.6 }}>{d.alternatives || "Not stated"}</p>
          <Label>Outcome</Label>
          <p style={{ margin:"4px 0 0", fontSize:13, color:"var(--foreground)", lineHeight:1.6 }}>{d.outcome}</p>
          {d.source_url && (
            <a href={d.source_url} target="_blank" rel="noopener noreferrer" style={{ display:"block", marginTop:10, fontSize:11, color:"var(--primary)" }}>View source →</a>
          )}
        </div>
      )}
    </div>
  );
}

function Label({ children }) {
  return <div style={{ fontSize:10, color:"var(--muted-foreground)", textTransform:"uppercase", letterSpacing:"0.12em", marginBottom:2 }}>{children}</div>;
}

// ── Main Component ────────────────────────────────────────────────────────────
export default function TeamWorkspace({
  onNavigate,
  embedded = false,            // true when the account menu / sidebar owns workspace navigation
  workspaces: workspacesProp,  // list from the app shell (embedded mode)
  workspaceId,                 // selected workspace (embedded mode)
  tab: externalTab,            // requested tab (embedded mode)
  onTabChange,
  createSignal = 0,            // bump to open the "new workspace" dialog
  onWorkspacesChanged,
  onWorkspaceCreated,
  onWorkspaceRemoved,
}) {
  const isMobile = useIsMobile();
  const [mobileShowList, setMobileShowList] = useState(!embedded);
  const [workspacesState, setWorkspaces] = useState(null);
  const workspaces = embedded ? (workspacesProp ?? workspacesState) : workspacesState;
  const [active, setActive]             = useState(null); // selected workspace detail
  const [decisions, setDecisions]       = useState([]);
  const [tensions, setTensions]         = useState([]);
  const [brief, setBrief]               = useState(null);
  const [tab, setTab]                   = useState("overview"); // overview | decisions | tensions | brief | settings
  const [showCreate, setShowCreate]     = useState(false);
  const [showInvite, setShowInvite]     = useState(false);
  const [showDecision, setShowDecision] = useState(false);
  const [briefLoading, setBriefLoading] = useState(false);
  const [chatInput, setChatInput]       = useState("");
  const [chatHistory, setChatHistory]   = useState([]);
  const [chatLoading, setChatLoading]   = useState(false);
  const [linkRepo, setLinkRepo]         = useState("");
  const [repoStatus, setRepoStatus]     = useState("");
  // admin panel state
  const [activity, setActivity]         = useState(null);
  const [auditLog, setAuditLog]         = useState(null);
  const [wsSettings, setWsSettings]     = useState(null);
  const [adminTab, setAdminTab]         = useState("activity"); // activity | audit | settings
  const [renaming, setRenaming]         = useState(false);
  const [newName, setNewName]           = useState("");
  const [transferTo, setTransferTo]     = useState("");
  const [adminMsg, setAdminMsg]         = useState("");

  const loadAdminData = useCallback((wid) => {
    authFetch(`${API}/teams/${wid}/activity`).then(r => r.ok ? r.json() : []).then(setActivity);
    authFetch(`${API}/teams/${wid}/audit`).then(r => r.ok ? r.json() : []).then(setAuditLog);
    authFetch(`${API}/teams/${wid}/settings`).then(r => r.ok ? r.json() : null).then(setWsSettings);
  }, []);

  const switchTab = useCallback((id) => {
    setTab(id);
    onTabChange?.(id);
    if (id === "admin" && active) loadAdminData(active.id);
  }, [active, loadAdminData, onTabChange]);

  // Load workspace list
  useEffect(() => {
    if (embedded) return;
    authFetch(`${API}/teams/me`).then(r => r.ok ? r.json() : []).then(setWorkspaces);
  }, [embedded]);

  // These effects intentionally synchronize externally controlled workspace navigation
  // and the create-workspace signal with local UI state.
  /* eslint-disable react-hooks/set-state-in-effect */
  // Embedded: follow the workspace chosen in the account menu / sidebar.
  useEffect(() => {
    if (!embedded || !workspaceId) return;
    if (active?.id === workspaceId) return;
    const ws = (workspaces || []).find(w => w.id === workspaceId);
    if (ws) {
      setActive(ws);
      setActivity(null);
      setAuditLog(null);
      setWsSettings(null);
      setChatHistory([]);
      setTab(externalTab || "overview");
    }
  }, [embedded, workspaceId, workspaces, active?.id, externalTab]);

  // Embedded: apply the tab chosen in the menu.
  useEffect(() => {
    if (embedded && externalTab && externalTab !== tab) switchTab(externalTab);
  }, [embedded, externalTab, active?.id, tab, switchTab]);

  // Embedded: the "New workspace" menu item.
  useEffect(() => {
    if (createSignal > 0) setShowCreate(true);
  }, [createSignal]);
  /* eslint-enable react-hooks/set-state-in-effect */

  // Load workspace detail when active workspace ID changes
  const activeId = active?.id;
  useEffect(() => {
    if (!activeId) return;
    const wid = activeId;
    authFetch(`${API}/teams/${wid}`).then(r => r.ok ? r.json() : null).then(d => d && setActive(d));
    authFetch(`${API}/teams/${wid}/decisions`).then(r => r.ok ? r.json() : []).then(setDecisions);
    authFetch(`${API}/teams/${wid}/tensions`).then(r => r.ok ? r.json() : []).then(setTensions);
    authFetch(`${API}/teams/${wid}/brief`).then(r => r.ok ? r.json() : null).then(setBrief);
  }, [activeId]);

  const handleCreated = useCallback(ws => {
    setWorkspaces(prev => [...(prev || []), ws]);
    setShowCreate(false);
    setActive(ws);
    onWorkspaceCreated?.(ws);
    onWorkspacesChanged?.();
  }, [onWorkspacesChanged, onWorkspaceCreated]);

  async function handleDecisionSaved() {
    const wid = active.id;
    setShowDecision(false);
    const [list, detail] = await Promise.all([
      authFetch(`${API}/teams/${wid}/decisions`).then(r => r.ok ? r.json() : null).catch(() => null),
      authFetch(`${API}/teams/${wid}`).then(r => r.ok ? r.json() : null).catch(() => null),
    ]);
    if (list) setDecisions(list);
    if (detail) setActive(detail);
  }

  async function generateBrief() {
    setBriefLoading(true);
    const res = await authFetch(`${API}/teams/${active.id}/brief`, { method: "POST" });
    setBriefLoading(false);
    if (res.ok) { const d = await res.json(); setBrief(d); }
  }

  async function linkGitHub() {
    if (!linkRepo.trim()) return;
    setRepoStatus("Saving…");
    const res = await authFetch(`${API}/teams/${active.id}/github?repo=${encodeURIComponent(linkRepo.trim())}`, { method: "PUT" });
    setRepoStatus(res.ok ? "✓ Linked. Add the webhook URL to your GitHub repo settings." : "Failed to link.");
  }

  async function sendChat() {
    if (!chatInput.trim() || chatLoading) return;
    const question = chatInput.trim();
    setChatInput("");
    setChatHistory(h => [...h, { role:"user", content: question }]);
    setChatLoading(true);
    const res = await authFetch(`${API}/teams/${active.id}/chat`, {
      method: "POST",
      body: JSON.stringify({ content: question }),
    });
    if (!res.ok) { setChatLoading(false); return; }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let answer = "";
    setChatHistory(h => [...h, { role:"assistant", content: "" }]);
    setChatLoading(false);
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      answer += decoder.decode(value, { stream: true });
      setChatHistory(h => h.map((m, i) => i === h.length - 1 ? { ...m, content: answer } : m));
    }
  }

  const card = { background:"var(--card)", border:"1px solid var(--border)", borderRadius:12, padding:"16px 20px" };
  const tabBtn = (id, label, onClick = setTab) => (
    <button onClick={() => onClick(id)} style={{ padding:"6px 14px", borderRadius:20, border:"none", cursor:"pointer", fontSize:12, fontWeight:500, background: tab===id ? "var(--primary)" : "transparent", color: tab===id ? "var(--primary-foreground)" : "var(--muted-foreground)", flexShrink:0, whiteSpace:"nowrap" }}>
      {label}
    </button>
  );

  // ── no workspaces yet ──
  if (workspaces !== null && workspaces.length === 0 && !active) {
    return (
      <div style={{ padding:isMobile ? 20 : 40, width:"100%", maxWidth:600, margin:"0 auto", textAlign:"center", boxSizing:"border-box" }}>
        <div style={{ fontSize:32, marginBottom:16 }}>◈</div>
        <h2 style={{ color:"var(--foreground)", fontSize:22, margin:"0 0 12px" }}>Team Workspaces</h2>
        <p style={{ color:"var(--muted-foreground)", fontSize:14, lineHeight:1.7, marginBottom:24 }}>
          Create a shared workspace for your team. Publish entries to a shared graph, log decisions by hand or from GitHub, and surface tensions between team members' thinking.
        </p>
        <div style={{ background:"var(--card)", border:"1px solid var(--border)", borderRadius:10, padding:"16px 20px", marginBottom:28, textAlign:"left" }}>
          <div style={{ fontSize:12, color:"var(--primary)", fontWeight:600, marginBottom:10 }}>Team plan — $29/seat/month · 3-seat minimum</div>
          {["Shared org knowledge graph","Auto-ADR from merged GitHub PRs","Ask the Org — RAG chat over team thinking","Cross-member tension detection","Onboarding brief for new hires"].map(f => (
            <div key={f} style={{ fontSize:12, color:"var(--muted-foreground)", padding:"4px 0", borderBottom:"1px solid var(--border)" }}>✦ {f}</div>
          ))}
        </div>
        <div style={{ display:"flex", flexDirection:isMobile ? "column" : "row", gap:12, justifyContent:"center" }}>
          <button onClick={() => setShowCreate(true)} style={{ width:isMobile ? "100%" : "auto", padding:"12px 28px", background:"var(--primary)", border:"none", borderRadius:10, color:"var(--primary-foreground)", fontSize:14, fontWeight:700, cursor:"pointer" }}>
            Create your first workspace
          </button>
          {onNavigate && (
            <button onClick={() => onNavigate("billing")} style={{ width:isMobile ? "100%" : "auto", padding:"12px 24px", background:"none", border:"1px solid var(--input)", borderRadius:10, color:"var(--muted-foreground)", fontSize:13, cursor:"pointer" }}>
              View pricing →
            </button>
          )}
        </div>
  
      {showCreate && <CreateWorkspaceModal onCreated={handleCreated} onClose={() => setShowCreate(false)} />}
      </div>
    );
  }

  // ── workspace list sidebar + detail ──
  return (
    <div className="tb-workspace-shell" style={{ display:"flex", height:"100%", overflow:"hidden" }}>
      <SplitPane id="team" disabled={isMobile} defaultSize={220} minSize={180} maxSize={400}
        left={!embedded && (!isMobile || mobileShowList) && (
      <div style={{ width:"100%", height:"100%", padding:"20px 0", flexShrink:0, overflowY:"auto" }}>
        <div style={{ padding:"0 16px 12px", fontSize:10, color:"var(--muted-foreground)", letterSpacing:"0.12em", textTransform:"uppercase" }}>Workspaces</div>
        {(workspaces || []).map(ws => (
          <button key={ws.id} onClick={() => { setActive(ws); switchTab("overview"); setMobileShowList(false); }}
            style={{ width:"100%", padding:"10px 16px", background: active?.id === ws.id ? "var(--accent)" : "transparent", border:"none", textAlign:"left", cursor:"pointer", borderLeft: active?.id === ws.id ? "2px solid var(--primary)" : "2px solid transparent" }}>
            <div style={{ fontSize:13, color:"var(--foreground)", fontWeight:500 }}>{ws.name}</div>
            {ws.role !== "member" && <div style={{ fontSize:10, color:"var(--muted-foreground)", marginTop:2, textTransform:"capitalize" }}>{ws.role}</div>}
          </button>
        ))}
        <button onClick={() => setShowCreate(true)} style={{ width:"100%", padding:"10px 16px", background:"transparent", border:"none", textAlign:"left", cursor:"pointer", color:"var(--muted-foreground)", fontSize:12, marginTop:4 }}>
          + New workspace
        </button>
      </div>
        )}
      >
      {/* Main content */}
      {(embedded || !isMobile || !mobileShowList) && (
      <div className="tb-workspace-content tb-scrollbar" style={{ flex:1, minWidth:0, width:"100%", boxSizing:"border-box", overflowY:"auto", padding:isMobile ? 16 : 32 }}>
        {isMobile && !embedded && (
          <button onClick={() => setMobileShowList(true)} style={{ display:"inline-flex", alignItems:"center", gap:8, marginBottom:16, padding:"8px 12px", background:"transparent", border:"1px solid var(--input)", borderRadius:8, color:"var(--primary)", fontSize:12, cursor:"pointer" }}>
            ← Workspaces
          </button>
        )}
        {!active ? (
          <div style={{ color:"var(--muted-foreground)", fontSize:14, marginTop:60, textAlign:"center" }}>{embedded ? "Loading workspace…" : "Select a workspace"}</div>
        ) : (
          <>
            {/* Header */}
            <div style={{ display:"flex", flexDirection:isMobile ? "column" : "row", gap:12, justifyContent:"space-between", alignItems:isMobile ? "stretch" : "flex-start", marginBottom:24 }}>
              <div>
                <h1 style={{ margin:0, fontSize:22, color:"var(--foreground)" }}>{active.name}</h1>
                <div style={{ fontSize:12, color:"var(--muted-foreground)", marginTop:4 }}>{active.stats?.member_count || 0} members · {active.stats?.published_entries || 0} published entries · {active.stats?.decisions || 0} decisions</div>
              </div>
              {(active.role === "admin" || active.role === "owner") && (
                <button onClick={() => setShowInvite(true)} style={{ padding:"8px 18px", background:"var(--primary)", border:"none", borderRadius:8, color:"var(--primary-foreground)", fontSize:12, fontWeight:600, cursor:"pointer" }}>
                  + Invite
                </button>
              )}
            </div>

            {active.locked && (
              <div role="alert" style={{ marginBottom:20, padding:"12px 16px", border:"1px solid color-mix(in srgb, var(--destructive) 35%, transparent)", borderRadius:8, color:"var(--destructive)", fontSize:13 }}>
                {active.locked}
              </div>
            )}

            {/* Tabs */}
            <div className="tb-workspace-tabs tb-scroll-x" style={{ display:"flex", gap:6, marginBottom:24, background:"var(--card)", padding:"4px 6px", borderRadius:24, width:isMobile ? "100%" : "fit-content", maxWidth:"100%", flexWrap:isMobile ? "nowrap" : "wrap", overflowX:isMobile ? "auto" : "visible", boxSizing:"border-box" }}>
              {[["overview","Overview"],["entries","Shared Entries"],["decisions",`Decisions (${decisions.length})`],["tensions",`Tensions (${tensions.length})`],["brief","Onboarding Brief"],["chat","Ask the Org"]].map(([id,label]) => tabBtn(id,label,switchTab))}
              {(active.role === "admin" || active.role === "owner") && tabBtn("settings", "Settings", switchTab)}
              {(active.role === "admin" || active.role === "owner") && tabBtn("admin", "Admin", switchTab)}
            </div>

            {tab === "entries" && <TeamEntries key={active.id} workspaceId={active.id} locked={!!active.locked} />}

            {/* Overview */}
            {tab === "overview" && (
              <div style={{ display:"grid", gridTemplateColumns:isMobile ? "1fr" : "1fr 1fr", gap:16 }}>
                <div style={card}>
                  <Label>Members</Label>
                  <div style={{ marginTop:10 }}>
                    {(active.members || []).map(m => (
                      <div key={m.id} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"8px 0", borderBottom:"1px solid var(--border)" }}>
                        <div>
                          <div style={{ fontSize:13, color:"var(--foreground)" }}>{m.display_name}</div>
                          <div style={{ fontSize:11, color:"var(--muted-foreground)" }}>{m.email}</div>
                        </div>
                        {active.role !== "member" && <div style={{ fontSize:11, color:"var(--muted-foreground)", textTransform:"capitalize", background:"var(--muted)", padding:"3px 10px", borderRadius:20 }}>{m.role}</div>}
                      </div>
                    ))}
                  </div>
                </div>
                <div style={card}>
                  <Label>Latest Decisions</Label>
                  <div style={{ marginTop:10 }}>
                    {decisions.slice(0, 3).map(d => (
                      <div key={d.id} style={{ padding:"8px 0", borderBottom:"1px solid var(--border)" }}>
                        <div style={{ fontSize:13, color:"var(--foreground)" }}>{d.title}</div>
                        <div style={{ fontSize:11, color:"var(--muted-foreground)", marginTop:2 }}>{d.author_name} · {d.created_at ? new Date(d.created_at).toLocaleDateString() : ""}</div>
                      </div>
                    ))}
                    {decisions.length === 0 && <div style={{ fontSize:13, color:"var(--muted-foreground)", marginTop:8 }}>No decisions logged yet. Add one from the Decisions tab.</div>}
                    {decisions.length > 3 && <button onClick={() => switchTab("decisions")} style={{ marginTop:10, background:"none", border:"none", color:"var(--primary)", cursor:"pointer", fontSize:12 }}>View all →</button>}
                  </div>
                </div>
                <div style={{ ...card, gridColumn:"1 / -1" }}>
                  <Label>Open Tensions</Label>
                  <div style={{ marginTop:10 }}>
                    {tensions.slice(0, 3).map((t, i) => (
                      <div key={i} style={{ display:"flex", gap:12, padding:"8px 0", borderBottom:"1px solid var(--border)", alignItems:"center" }}>
                        <span style={{ fontSize:18, color:"var(--destructive)" }}>⟷</span>
                        <div>
                          <span style={{ fontSize:13, color:"var(--foreground)" }}>{t.user_a_name}</span>
                          <span style={{ fontSize:12, color:"var(--muted-foreground)" }}> and </span>
                          <span style={{ fontSize:13, color:"var(--foreground)" }}>{t.user_b_name}</span>
                          <span style={{ fontSize:12, color:"var(--muted-foreground)" }}> hold conflicting views on </span>
                          <span style={{ fontSize:13, color:"var(--primary)" }}>{t.concept}</span>
                        </div>
                      </div>
                    ))}
                    {tensions.length === 0 && <div style={{ fontSize:13, color:"var(--muted-foreground)", marginTop:8 }}>No cross-member tensions detected yet.</div>}
                  </div>
                </div>
              </div>
            )}

            {/* Decisions */}
            {tab === "decisions" && (
              <div>
                <div style={{ fontSize:13, color:"var(--muted-foreground)", marginBottom:20, lineHeight:1.7 }}>
                  Record what your team decided, why, and what else was considered. Teams on GitHub also get decisions logged automatically from merged PRs.
                </div>
                <button onClick={() => setShowDecision(true)} style={{ marginBottom:20, padding:"8px 18px", background:"var(--primary)", border:"none", borderRadius:8, color:"var(--primary-foreground)", fontSize:12, fontWeight:600, cursor:"pointer" }}>
                  Log a decision
                </button>
                {decisions.length === 0
                  ? <div style={{ color:"var(--muted-foreground)", fontSize:14 }}>No decisions yet. Log your first one above, or link a GitHub repo in Settings.</div>
                  : decisions.map(d => <DecisionCard key={d.id} d={d} />)
                }
              </div>
            )}

            {/* Tensions */}
            {tab === "tensions" && (
              <div>
                <div style={{ fontSize:13, color:"var(--muted-foreground)", marginBottom:20, lineHeight:1.7 }}>
                  Tensions appear when two members hold conflicting views on the same concept in their published entries. Surfacing these early prevents silent misalignment from growing.
                </div>
                {tensions.length === 0
                  ? <div style={{ color:"var(--muted-foreground)", fontSize:14 }}>No cross-member tensions detected. This updates as more entries are published to the team graph.</div>
                  : tensions.map((t, i) => (
                    <div key={i} style={{ ...card, marginBottom:12 }}>
                      <div style={{ display:"flex", gap:12, alignItems:"flex-start" }}>
                        <span style={{ fontSize:20, color:"var(--destructive)", marginTop:2 }}>⟷</span>
                        <div>
                          <div style={{ fontSize:14, color:"var(--foreground)", marginBottom:6 }}>
                            <strong>{t.user_a_name}</strong> <span style={{ color:"var(--muted-foreground)" }}>vs</span> <strong>{t.user_b_name}</strong> <span style={{ color:"var(--muted-foreground)" }}>on</span> <span style={{ color:"var(--primary)" }}>{t.concept}</span>
                          </div>
                          <div style={{ fontSize:12, color:"var(--muted-foreground)" }}>
                            {t.user_a_name}'s entry: {new Date(t.date_a).toLocaleDateString()} · {t.user_b_name}'s entry: {new Date(t.date_b).toLocaleDateString()}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))
                }
              </div>
            )}

            {/* Onboarding Brief */}
            {tab === "brief" && (
              <div>
                <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:20 }}>
                  <div style={{ fontSize:13, color:"var(--muted-foreground)" }}>
                    A Claude-generated brief for new members — covers the team's key themes, recent decisions, and how to contribute.
                  </div>
                  <div style={{ display:"flex", gap:8, flexShrink:0, marginLeft:16 }}>
                    <button onClick={generateBrief} disabled={briefLoading} style={{ padding:"8px 16px", background:"var(--primary)", border:"none", borderRadius:8, color:"var(--primary-foreground)", fontSize:12, fontWeight:600, cursor:"pointer", opacity: briefLoading ? 0.6 : 1 }}>
                      {briefLoading ? "Generating…" : brief?.text ? "Regenerate" : "Generate Brief"}
                    </button>
                    {brief?.text && (
                      <a href={`${API}/teams/${active.id}/brief/pdf`}
                        onClick={e => {
                          e.preventDefault();
                            authFetch(`${API}/teams/${active.id}/brief/pdf`)
                          .then(r => r.ok ? r.blob() : Promise.reject("Failed"))
                          .then(blob => {
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement("a");
                            a.href = url;
                            a.download = `ThoughtB_Brief_${active.name.replace(/\s+/g, "_")}.pdf`;
                            a.click();
                            URL.revokeObjectURL(url);
                          })
                          .catch(() => alert("Failed to download PDF"));
                        }}
                        style={{ padding:"8px 16px", background:"none", border:"1px solid var(--input)", borderRadius:8, color:"var(--muted-foreground)", fontSize:12, cursor:"pointer", textDecoration:"none", display:"flex", alignItems:"center", gap:6 }}>
                        ↓ Download PDF
                      </a>
                    )}
                  </div>
                </div>
                {brief?.text
                  ? <div style={{ ...card, whiteSpace:"pre-wrap", fontSize:13, color:"var(--foreground)", lineHeight:1.8 }}>{brief.text}</div>
                  : <div style={{ color:"var(--muted-foreground)", fontSize:14 }}>No brief generated yet. Click Generate Brief to create one.</div>
                }
              </div>
            )}

            {/* Ask the Org */}
            {tab === "chat" && (
              <div className="tb-workspace-chat" style={{ display:"flex", flexDirection:"column", height:"calc(100vh - 200px)", maxHeight:600 }}>
                <div style={{ fontSize:13, color:"var(--muted-foreground)", marginBottom:16, lineHeight:1.7 }}>
                  Ask anything grounded in your team's published entries and decision log. Answers are cited by author and date.
                </div>
                <div style={{ flex:1, overflowY:"auto", display:"flex", flexDirection:"column", gap:12, marginBottom:16 }}>
                  {chatHistory.length === 0 && (
                    <div style={{ color:"var(--muted-foreground)", fontSize:13, marginTop:40, textAlign:"center" }}>
                      Try: "Why did we choose this architecture?" or "What does the team think about autonomy?"
                    </div>
                  )}
                  {chatHistory.map((m, i) => (
                    <div key={i} style={{ alignSelf: m.role==="user" ? "flex-end" : "flex-start", maxWidth:"80%" }}>
                      <div style={{ background: m.role==="user" ? "var(--primary)" : "var(--muted)", color: m.role==="user" ? "var(--primary-foreground)" : "var(--foreground)", padding:"10px 14px", borderRadius:10, fontSize:13, lineHeight:1.7, whiteSpace:"pre-wrap" }}>
                        {m.content || <span style={{ opacity:0.5 }}>Thinking…</span>}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="tb-workspace-flex-row" style={{ display:"flex", gap:10 }}>
                  <input value={chatInput} onChange={e => setChatInput(e.target.value)}
                    onKeyDown={e => e.key==="Enter" && !e.shiftKey && sendChat()}
                    placeholder="Ask the org's knowledge…"
                    style={{ flex:1, padding:"10px 14px", background:"var(--card)", border:"1px solid var(--border)", borderRadius:8, color:"var(--foreground)", fontSize:13 }} />
                  <button onClick={sendChat} disabled={chatLoading || !chatInput.trim()}
                    style={{ padding:"10px 18px", background:"var(--primary)", border:"none", borderRadius:8, color:"var(--primary-foreground)", fontSize:13, fontWeight:600, cursor:"pointer", opacity: chatLoading||!chatInput.trim() ? 0.5 : 1 }}>
                    {chatLoading ? "…" : "Send"}
                  </button>
                </div>
              </div>
            )}

            {/* Settings */}
            {tab === "settings" && (
              <div style={{ maxWidth:520 }}>
                <h3 style={{ color:"var(--foreground)", fontSize:15, margin:"0 0 20px" }}>GitHub Auto-ADR</h3>
                <p style={{ color:"var(--muted-foreground)", fontSize:13, lineHeight:1.7, marginBottom:16 }}>
                  Link a GitHub repo to this workspace. When a PR is merged, ThoughtB automatically generates an Architecture Decision Record from the PR title and description.
                </p>
                <div style={{ display:"flex", gap:10 }}>
                  <input value={linkRepo} onChange={e => setLinkRepo(e.target.value)} placeholder="org/repo-name"
                    style={{ flex:1, padding:"9px 14px", background:"var(--card)", border:"1px solid var(--input)", borderRadius:8, color:"var(--foreground)", fontSize:13 }} />
                  <button onClick={linkGitHub} style={{ padding:"9px 18px", background:"var(--primary)", border:"none", borderRadius:8, color:"var(--primary-foreground)", fontSize:13, fontWeight:600, cursor:"pointer" }}>Link</button>
                </div>
                {repoStatus && <div style={{ marginTop:10, fontSize:13, color: repoStatus.startsWith("✓") ? "var(--success)" : "var(--destructive)" }}>{repoStatus}</div>}
                {repoStatus.startsWith("✓") && (
                  <div style={{ marginTop:12, background:"var(--card)", border:"1px solid var(--border)", borderRadius:8, padding:"12px 16px" }}>
                    <div style={{ fontSize:11, color:"var(--muted-foreground)", marginBottom:6 }}>Webhook URL — add this in your GitHub repo → Settings → Webhooks</div>
                    <div style={{ fontSize:12, color:"var(--primary)", userSelect:"all", wordBreak:"break-all" }}>
                      {`${API.replace("/api","")}/github/webhook`}
                    </div>
                    <div style={{ fontSize:11, color:"var(--muted-foreground)", marginTop:8 }}>Select event: <strong>Pull requests</strong>. Content type: <strong>application/json</strong>.</div>
                  </div>
                )}

                <h3 style={{ color:"var(--foreground)", fontSize:15, margin:"32px 0 16px" }}>Members</h3>
                {(active.members || []).map(m => (
                  <div key={m.id} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"10px 0", borderBottom:"1px solid var(--border)" }}>
                    <div>
                      <div style={{ fontSize:13, color:"var(--foreground)" }}>{m.display_name}</div>
                      <div style={{ fontSize:11, color:"var(--muted-foreground)" }}>{m.email}</div>
                    </div>
                    <div style={{ display:"flex", gap:8, alignItems:"center" }}>
                      <span style={{ fontSize:11, color:"var(--muted-foreground)", textTransform:"capitalize" }}>{m.role}</span>
                      {active.role === "owner" && m.role !== "owner" && (
                        <button onClick={async () => {
                          const newRole = m.role === "member" ? "admin" : "member";
                          await authFetch(`${API}/teams/${active.id}/members/${m.id}/role`, { method:"PUT", body: JSON.stringify({ role: newRole }) });
                          setActive(a => ({ ...a, members: a.members.map(x => x.id === m.id ? { ...x, role: newRole } : x) }));
                        }} style={{ fontSize:11, color:"var(--primary)", background:"none",  cursor:"pointer", padding:"2px 8px", borderRadius:4, border:"1px solid var(--input)" }}>
                          Make {m.role === "member" ? "admin" : "member"}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}


            {/* Admin Panel */}
            {tab === "admin" && (
              <div>
                {/* Sub-tabs */}
                <div className="tb-workspace-admin-subtabs tb-scroll-x" style={{ display:"flex", gap:6, marginBottom:24, background:"var(--card)", padding:"4px 6px", borderRadius:20, width:"fit-content" }}>
                  {[["activity","Activity Log"],["audit","Audit Trail"],["settings","Workspace Settings"]].map(([id, label]) => (
                    <button key={id} onClick={() => setAdminTab(id)} style={{ padding:"5px 12px", borderRadius:16, border:"none", cursor:"pointer", fontSize:11, fontWeight:500, background: adminTab===id ? "var(--secondary)" : "transparent", color: adminTab===id ? "var(--foreground)" : "var(--muted-foreground)" }}>
                      {label}
                    </button>
                  ))}
                </div>

                {/* Activity Log */}
                {adminTab === "activity" && (
                  <div>
                    <div style={{ fontSize:12, color:"var(--muted-foreground)", marginBottom:16, lineHeight:1.7 }}>
                      Who is contributing to the team graph, and how recently. Procurement teams use this to verify adoption before renewal.
                    </div>
                    {!activity
                      ? <div style={{ color:"var(--muted-foreground)", fontSize:13 }}>Loading…</div>
                      : (
                        <div className="tb-workspace-table-scroll tb-scrollbar"><table style={{ width:"100%", borderCollapse:"collapse", fontSize:12 }}>
                          <thead>
                            <tr style={{ borderBottom:"1px solid var(--border)" }}>
                              {["Member","Role","Joined","Last wrote","Published entries","Last published"].map(h => (
                                <th key={h} style={{ padding:"6px 12px", textAlign:"left", color:"var(--muted-foreground)", fontWeight:500, fontSize:10, textTransform:"uppercase", letterSpacing:"0.1em" }}>{h}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {activity.map(m => (
                              <tr key={m.user_id} style={{ borderBottom:"1px solid var(--border)" }}>
                                <td style={{ padding:"10px 12px" }}>
                                  <div style={{ color:"var(--foreground)", fontWeight:500 }}>{m.display_name}</div>
                                  <div style={{ color:"var(--muted-foreground)", fontSize:11 }}>{m.email}</div>
                                </td>
                                <td style={{ padding:"10px 12px", color:"var(--muted-foreground)", textTransform:"capitalize" }}>{m.role}</td>
                                <td style={{ padding:"10px 12px", color:"var(--muted-foreground)" }}>{m.joined_at ? new Date(m.joined_at).toLocaleDateString() : "—"}</td>
                                <td style={{ padding:"10px 12px", color: m.last_wrote_at ? "var(--foreground)" : "var(--muted-foreground)" }}>
                                  {m.last_wrote_at ? new Date(m.last_wrote_at).toLocaleDateString() : "Never"}
                                </td>
                                <td style={{ padding:"10px 12px", textAlign:"center", color: m.published_count > 0 ? "var(--primary)" : "var(--muted-foreground)" }}>
                                  {m.published_count}
                                </td>
                                <td style={{ padding:"10px 12px", color: m.last_published_at ? "var(--foreground)" : "var(--muted-foreground)" }}>
                                  {m.last_published_at ? new Date(m.last_published_at).toLocaleDateString() : "Never"}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table></div>
                      )
                    }
                  </div>
                )}

                {/* Audit Trail */}
                {adminTab === "audit" && (() => {
                  const EVENT_LABELS = {
                    member_joined:        "joined the workspace",
                    member_removed:       "was removed",
                    role_changed:         "had their role changed",
                    entry_published:      "published an entry to the team graph",
                    entry_unpublished:    "unpublished an entry",
                    github_linked:        "linked a GitHub repo",
                    decision_created:     "logged a decision",
                    region_changed:       "changed the data region",
                    workspace_renamed:    "renamed the workspace",
                    ownership_transferred:"transferred ownership",
                  };
                  return (
                    <div>
                      <div style={{ fontSize:12, color:"var(--muted-foreground)", marginBottom:16, lineHeight:1.7 }}>
                        Full chronological record of admin actions. Required by most procurement / security teams.
                      </div>
                      {!auditLog
                        ? <div style={{ color:"var(--muted-foreground)", fontSize:13 }}>Loading…</div>
                        : auditLog.length === 0
                        ? <div style={{ color:"var(--muted-foreground)", fontSize:13 }}>No events yet.</div>
                        : auditLog.map(e => (
                          <div key={e.id} style={{ display:"flex", gap:12, padding:"9px 0", borderBottom:"1px solid var(--border)", alignItems:"flex-start" }}>
                            <div style={{ width:8, height:8, borderRadius:"50%", background:"var(--primary)", marginTop:5, flexShrink:0 }} />
                            <div style={{ flex:1 }}>
                              <span style={{ color:"var(--foreground)", fontSize:12 }}>{e.actor_name || "System"}</span>
                              {" "}
                              <span style={{ color:"var(--muted-foreground)", fontSize:12 }}>{EVENT_LABELS[e.type] || e.type}</span>
                              {e.target_name && e.target_name !== e.actor_name && (
                                <span style={{ color:"var(--muted-foreground)", fontSize:12 }}> → <span style={{ color:"var(--foreground)" }}>{e.target_name}</span></span>
                              )}
                            </div>
                            <div style={{ color:"var(--muted-foreground)", fontSize:11, flexShrink:0 }}>
                              {e.created_at ? new Date(e.created_at).toLocaleString() : ""}
                            </div>
                          </div>
                        ))
                      }
                    </div>
                  );
                })()}

                {/* Workspace Settings */}
                {adminTab === "settings" && wsSettings && (
                  <div style={{ maxWidth:480 }}>
                    {adminMsg && (
                      <div style={{ marginBottom:16, padding:"10px 14px", borderRadius:8, background: adminMsg.startsWith("✓") ? "color-mix(in srgb, var(--success) 10%, transparent)" : "color-mix(in srgb, var(--destructive) 10%, transparent)", border:`1px solid ${adminMsg.startsWith("✓") ? "color-mix(in srgb, var(--success) 35%, transparent)" : "color-mix(in srgb, var(--destructive) 35%, transparent)"}`, fontSize:12, color: adminMsg.startsWith("✓") ? "var(--success)" : "var(--destructive)" }}>
                        {adminMsg}
                      </div>
                    )}

                    {/* Rename */}
                    <div style={{ marginBottom:28 }}>
                      <div style={{ fontSize:12, color:"var(--foreground)", fontWeight:600, marginBottom:10 }}>Rename workspace</div>
                      <div className="tb-workspace-flex-row" style={{ display:"flex", gap:10 }}>
                        <input value={renaming ? newName : wsSettings.name}
                          onChange={e => { setRenaming(true); setNewName(e.target.value); }}
                          style={{ flex:1, padding:"9px 14px", background:"var(--card)", border:"1px solid var(--input)", borderRadius:8, color:"var(--foreground)", fontSize:13 }} />
                        {renaming && (
                          <button onClick={async () => {
                            const res = await authFetch(`${API}/teams/${active.id}/settings/rename`, { method:"PUT", body: JSON.stringify({ name: newName }) });
                            const d = await res.json();
                            if (res.ok) { setAdminMsg("✓ Renamed"); setWsSettings(s => ({ ...s, name: newName })); setActive(a => ({ ...a, name: newName })); setRenaming(false); }
                            else setAdminMsg(typeof d.detail === "string" ? d.detail : d.detail?.message || "Failed to rename");
                            setTimeout(() => setAdminMsg(""), 3000);
                          }} style={{ padding:"9px 18px", background:"var(--primary)", border:"none", borderRadius:8, color:"var(--primary-foreground)", fontSize:13, fontWeight:600, cursor:"pointer" }}>Save</button>
                        )}
                      </div>
                    </div>

                    {/* Data residency */}
                    <div style={{ marginBottom:28 }}>
                      <div style={{ fontSize:12, color:"var(--foreground)", fontWeight:600, marginBottom:4 }}>Data residency</div>
                      <div style={{ fontSize:11, color:"var(--muted-foreground)", marginBottom:10, lineHeight:1.6 }}>
                        Declares which region your team's data is processed in. Required by EU/GDPR and enterprise security reviews.
                      </div>
                      <div className="tb-workspace-flex-row" style={{ display:"flex", gap:10 }}>
                        <select
                          value={wsSettings.data_region}
                          onChange={async e => {
                            const region = e.target.value;
                            const res = await authFetch(`${API}/teams/${active.id}/settings/region`, { method:"PUT", body: JSON.stringify({ region }) });
                            const d = await res.json();
                            if (res.ok) { setAdminMsg(`✓ Data region set to ${d.label}`); setWsSettings(s => ({ ...s, data_region: region, data_region_label: d.label })); }
                            else setAdminMsg(typeof d.detail === "string" ? d.detail : d.detail?.message || "Failed");
                            setTimeout(() => setAdminMsg(""), 4000);
                          }}
                          style={{ flex:1, padding:"9px 14px", background:"var(--card)", border:"1px solid var(--input)", borderRadius:8, color:"var(--foreground)", fontSize:13 }}
                        >
                          {(wsSettings.available_regions || []).map(r => (
                            <option key={r.value} value={r.value}>{r.label}</option>
                          ))}
                        </select>
                      </div>
                      <div style={{ marginTop:8, fontSize:11, color:"var(--muted-foreground)" }}>
                        Current: <span style={{ color:"var(--muted-foreground)" }}>{wsSettings.data_region_label}</span>
                      </div>
                    </div>

                    {/* Transfer ownership — owner only */}
                    {active.role === "owner" && (
                      <div style={{ marginBottom:28, padding:"16px", border:"1px solid color-mix(in srgb, var(--destructive) 20%, transparent)", borderRadius:8 }}>
                        <div style={{ fontSize:12, color:"var(--destructive)", fontWeight:600, marginBottom:4 }}>Transfer ownership</div>
                        <div style={{ fontSize:11, color:"var(--muted-foreground)", marginBottom:10, lineHeight:1.6 }}>
                          You will become an admin. The new owner will manage billing and workspace settings.
                        </div>
                        <select value={transferTo} onChange={e => setTransferTo(e.target.value)}
                          style={{ width:"100%", padding:"9px 14px", background:"var(--card)", border:"1px solid var(--input)", borderRadius:8, color:"var(--foreground)", fontSize:13, marginBottom:10 }}>
                          <option value="">Select new owner…</option>
                          {(active.members || []).filter(m => m.id !== active.members.find(x => x.role === "owner")?.id).map(m => (
                            <option key={m.id} value={m.id}>{m.display_name} ({m.email})</option>
                          ))}
                        </select>
                        <button disabled={!transferTo} onClick={async () => {
                          if (!window.confirm("Transfer ownership? You will become an admin.")) return;
                          const res = await authFetch(`${API}/teams/${active.id}/settings/transfer`, { method:"PUT", body: JSON.stringify({ new_owner_id: transferTo }) });
                          const d = await res.json();
                          if (res.ok) { setAdminMsg("✓ Ownership transferred"); setTransferTo(""); loadAdminData(active.id); }
                          else setAdminMsg(typeof d.detail === "string" ? d.detail : d.detail?.message || "Failed");
                          setTimeout(() => setAdminMsg(""), 4000);
                        }} style={{ padding:"8px 18px", background:"color-mix(in srgb, var(--destructive) 10%, transparent)", border:"1px solid color-mix(in srgb, var(--destructive) 35%, transparent)", borderRadius:8, color:"var(--destructive)", fontSize:12, cursor:"pointer", opacity: !transferTo ? 0.5 : 1 }}>
                          Transfer ownership
                        </button>
                      </div>
                    )}

                    {/* Danger zone — delete workspace */}
                    {active.role === "owner" && (
                      <div style={{ padding:"16px", border:"1px solid color-mix(in srgb, var(--destructive) 20%, transparent)", borderRadius:8 }}>
                        <div style={{ fontSize:12, color:"var(--destructive)", fontWeight:600, marginBottom:4 }}>Delete workspace</div>
                        <div style={{ fontSize:11, color:"var(--muted-foreground)", marginBottom:12, lineHeight:1.6 }}>
                          Permanently removes the workspace, all decisions, and all team graph connections. Published entry contributions are disconnected but the entries themselves remain in members' private journals.
                        </div>
                        <button onClick={async () => {
                          if (!window.confirm(`Delete "${active.name}" permanently? This cannot be undone.`)) return;
                          const res = await authFetch(`${API}/teams/${active.id}`, { method:"DELETE" });
                          if (res.ok) {
                            const removedId = active.id;
                            setActive(null);
                            setWorkspaces(ws => (ws || []).filter(w => w.id !== removedId));
                            setMobileShowList(true);
                            onWorkspaceRemoved?.(removedId);
                            onWorkspacesChanged?.();
                          }
                        }} style={{ padding:"8px 18px", background:"color-mix(in srgb, var(--destructive) 10%, transparent)", border:"1px solid color-mix(in srgb, var(--destructive) 35%, transparent)", borderRadius:8, color:"var(--destructive)", fontSize:12, cursor:"pointer" }}>
                          Delete workspace
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
      </div>
      )}

      </SplitPane>

      {showCreate && <CreateWorkspaceModal onCreated={handleCreated} onClose={() => setShowCreate(false)} />}
      {showInvite && active && <InviteModal workspaceId={active.id} onClose={() => setShowInvite(false)} />}
      {showDecision && active && <LogDecisionModal workspaceId={active.id} onSaved={handleDecisionSaved} onClose={() => setShowDecision(false)} />}
    </div>
  );
}
