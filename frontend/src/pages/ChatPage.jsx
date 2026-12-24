import { useState, useEffect, useRef, useCallback } from "react";
import TopbarTitle from "@/components/TopbarTitle";
import { authFetch } from "../auth/authService";
import { useIsMobile } from "../hooks/useIsMobile";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuShortcut, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import RenameDialog from "@/components/RenameDialog";
import { ChevronDown, Pencil, Trash2, Plus, Pin, Share2, Copy, Lock, Folder, Archive } from "lucide-react";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";

const C = {
  bg: "var(--background)",
  gold: "var(--primary)",
  goldFaint: "color-mix(in srgb, var(--primary) 10%, transparent)",
  goldMuted: "color-mix(in srgb, var(--primary) 50%, transparent)",
  text: "var(--foreground)",
  textMuted: "var(--muted-foreground)",
  border: "var(--border)",
  surface: "var(--card)",
};

const css = `
  @keyframes chat-fade { from { opacity:0; transform:translateY(6px); } to { opacity:1; transform:translateY(0); } }
  @keyframes chat-blink { 0%,100% { opacity:1; } 50% { opacity:0; } }
  .chat-bubble { animation: chat-fade 0.2s ease; }
  .chat-session:hover { background: color-mix(in srgb, var(--primary) 6%, transparent) !important; }
  .chat-composer textarea::placeholder { color: color-mix(in srgb, var(--foreground) 30%, transparent); }
  .chat-cursor { animation: chat-blink 1s step-end infinite; }
  .chat-layout { width:100%; min-width:0; min-height:0; overflow:hidden; }
  .chat-sidebar { min-width:0; }
  .chat-main { min-height:0; }
  .chat-messages { min-height:0; overscroll-behavior:contain; }
  .chat-message { max-width:min(70%, 760px); overflow-wrap:anywhere; }
  .chat-composer { align-items:center; }
  .chat-composer-shell {
    display:flex;
    align-items:flex-end;
    gap:12px;
    width:100%;
    max-width:900px;
    margin:0 auto;
    padding:10px 12px 10px 18px;
    background:color-mix(in srgb, var(--foreground) 4.5%, transparent);
    border:1px solid color-mix(in srgb, var(--primary) 24%, transparent);
    border-radius:var(--radius-composer);
    box-shadow:var(--shadow-card);
    transition:border-color .2s ease, box-shadow .2s ease, background .2s ease;
  }
  .chat-composer-shell:focus-within {
    border-color:color-mix(in srgb, var(--primary) 58%, transparent);
    background:color-mix(in srgb, var(--foreground) 6%, transparent);
    box-shadow:0 0 0 3px color-mix(in srgb, var(--primary) 5.5%, transparent);
  }
  .chat-composer-shell textarea {
    display:block;
    flex:1;
    width:100%;
    min-width:0;
    min-height:26px;
    max-height:180px;
    padding:5px 0;
    overflow-y:auto;
    resize:none;
    background:transparent;
    border:0;
    outline:none;
    color:var(--foreground);
    font:inherit;
    font-size:14px;
    line-height:1.6;
  }
  .chat-composer-shell textarea,
  .chat-composer-shell textarea:focus,
  .chat-composer-shell textarea:focus-visible {
    border:0 !important;
    outline:none !important;
    box-shadow:none !important;
    background:transparent !important;
    border-radius:0 !important;
  }
  .chat-send-button {
    display:grid;
    place-items:center;
    flex:0 0 38px;
    width:38px;
    height:38px;
    padding:0;
    border:1px solid color-mix(in srgb, var(--primary) 40%, transparent);
    border-radius:50%;
    background:color-mix(in srgb, var(--primary) 14%, transparent);
    color:var(--primary);
    font-size:22px;
    line-height:1;
    cursor:pointer;
    transition:background .2s ease, transform .2s ease, opacity .2s ease;
  }
  .chat-send-button:not(:disabled):hover {
    background:color-mix(in srgb, var(--primary) 28%, transparent);
    transform:translateY(-1px);
  }
  .chat-send-button:disabled {
    opacity:.35;
    cursor:default;
  }
  .chat-layout button:focus-visible,
  .chat-layout textarea:focus-visible {
    outline:2px solid var(--primary);
    outline-offset:2px;
  }
  .chat-session { transition:background 0.15s ease; }
  .chat-session-actions { opacity:0; transition:opacity 0.15s ease; }
  .chat-session:hover .chat-session-actions,
  .chat-session:focus-within .chat-session-actions,
  .chat-session[data-active="true"] .chat-session-actions { opacity:1; }
  @media (max-width:768px) {
    .chat-session-actions { opacity:1; }
  }
  @media (max-width:768px) {
    .chat-messages { padding:20px 16px !important; }
    .chat-message { max-width:88% !important; }
    .chat-composer { gap:8px !important; padding:12px 14px !important; }
    .chat-composer textarea { min-width:0; min-height:44px; }
    .chat-composer button { min-height:44px; padding-left:14px !important; padding-right:14px !important; }
    .chat-composer-shell .chat-send-button {
      flex-basis:44px;
      width:44px;
      height:44px;
      min-height:44px;
      padding:0 !important;
      border-radius:50%;
    }
  }
  @media (prefers-reduced-motion:reduce) {
    .chat-bubble,.chat-session,.chat-cursor { animation:none !important; transition:none !important; }
  }
`;

function injectStyles() {
  if (typeof document !== "undefined" && !document.getElementById("chat-styles")) {
    const el = document.createElement("style");
    el.id = "chat-styles";
    el.textContent = css;
    document.head.appendChild(el);
  }
}

export default function ChatPage({ onNavigate }) {
  injectStyles();
  const isMobile = useIsMobile();
  const [sessions, setSessions] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [renameTarget, setRenameTarget] = useState(null);
  const [renameTitle, setRenameTitle] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [renameError, setRenameError] = useState("");
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [quota, setQuota] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const bottomRef = useRef(null);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  const openSession = useCallback(async (id) => {
    setActiveId(id);
    setError("");
    const r = await authFetch(`${API}/chat/sessions/${id}/messages`);
    setMessages(r.ok ? await r.json() : []);
  }, []);

  const loadSessions = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, qRes] = await Promise.all([
        authFetch(`${API}/chat/sessions`),
        authFetch(`${API}/chat/quota`).catch(() => null),
      ]);
      // Hide empty "New conversation" leftovers; a new chat is only saved once you send a message.
      const s = (sRes.ok ? await sRes.json() : []).filter((x) => x.message_count == null || x.message_count > 0);
      setSessions(s);
      if (qRes?.ok) setQuota(await qRes.json());
      if (s.length) await openSession(s[0].id);
    } catch {
      setError("Could not load conversations.");
    } finally {
      setLoading(false);
    }
  }, [openSession]);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  // A new chat is an unsaved draft; handleSend creates the conversation with the first message.
  function newChat() {
    setActiveId(null);
    setMessages([]);
    setError("");
  }

  async function removeSession(id) {
    const response = await authFetch(`${API}/chat/sessions/${id}`, { method: "DELETE" });
    if (!response.ok) {
      setError("Could not delete this conversation.");
      return;
    }
    const rest = sessions.filter((s) => s.id !== id);
    setSessions(rest);
    if (activeId === id) {
      if (rest.length) openSession(rest[0].id);
      else { setActiveId(null); setMessages([]); }
    }
  }

  async function saveSessionRename(e) {
    e?.preventDefault();
    if (!renameTarget || !renameTitle.trim() || renaming) return;

    const title = renameTitle.trim();
    setRenaming(true);
    setRenameError("");
    try {
      const response = await authFetch(`${API}/chat/sessions/${renameTarget.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title }),
      });
      if (!response.ok) {
        setRenameError("Could not rename this conversation.");
        return;
      }
      setSessions((prev) => prev.map((session) =>
        session.id === renameTarget.id ? { ...session, title } : session
      ));
      setRenameTarget(null);
      setRenameTitle("");
    } catch {
      setRenameError("Could not rename this conversation. Check your connection.");
    } finally {
      setRenaming(false);
    }
  }

  async function handleSend(e) {
    e?.preventDefault();
    const text = input.trim();
    if (!text || streaming) return;
    setInput("");
    setError("");

    let sid = activeId;
    if (!sid) {
      const r = await authFetch(`${API}/chat/sessions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: text.slice(0, 40) }),
      });
      if (r.status === 402) { setInput(text); return; }   // <TrialGate /> handles the prompt
      if (!r.ok) { setError("Could not start a conversation."); return; }
      const s = await r.json();
      sid = s.id;
      setSessions((prev) => [s, ...prev]);
      setActiveId(sid);
    }

    setMessages((m) => [...m, { role: "user", content: text }, { role: "assistant", content: "" }]);
    setStreaming(true);

    try {
      const res = await authFetch(`${API}/chat/sessions/${sid}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: text }),
      });

      if (!res.ok) {
        let detail = await res.text();
        try { detail = JSON.parse(detail).detail ?? detail; } catch { /* keep raw */ }
        // detail is either a plain string or {reason, message} from the 402 gates
        const msg = (detail && typeof detail === "object") ? detail.message : detail;
        if (detail && typeof detail === "object" && (detail.reason === "trial_ended" || detail.reason === "limit_reached")) {
          setQuota((q) => ({ ...q, remaining: 0, trial_ended: detail.reason === "trial_ended" }));
        }
        throw new Error(msg || `Request failed (${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        setMessages((m) => {
          const copy = [...m];
          copy[copy.length - 1] = { role: "assistant", content: copy[copy.length - 1].content + chunk };
          return copy;
        });
      }
      // Reload so the reply carries the entries it was based on
      const saved = await authFetch(`${API}/chat/sessions/${sid}/messages`);
      if (saved.ok) setMessages(await saved.json());
      if (quota?.remaining != null) setQuota((q) => ({ ...q, remaining: Math.max(0, q.remaining - 1) }));
    } catch (err) {
      setMessages((m) => m.slice(0, -2)); // drop the optimistic user+assistant bubbles
      setError(err.message || "Something went wrong.");
      setInput(text);
    } finally {
      setStreaming(false);
    }
  }

  return (
    <div className="chat-layout" style={{ display: "flex", height: "100%", fontFamily: "var(--font-sans)" }}>
      {/* ── Conversation ─────────────────────────────────────────────────── */}
      <main className="chat-main" style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
        <TopbarTitle isMobile={isMobile} mobileStyle={{ minHeight: 58, padding: "8px 12px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" className="tb-title-trigger" aria-label="Conversation options">
                <span>{sessions.find((session) => session.id === activeId)?.title || "New conversation"}</span>
                <ChevronDown size={15} aria-hidden="true" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" sideOffset={8} className="tb-menu-surface w-72 max-h-[70vh] overflow-y-auto">
              <DropdownMenuLabel className="tb-menu-head normal-case tracking-normal">
                <div className="tb-menu-head-title">Conversations</div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator className="tb-menu-sep" />
              <DropdownMenuItem className="tb-menu-row" onSelect={newChat}><Plus size={15} /> New conversation</DropdownMenuItem>
              {sessions.length > 0 && <DropdownMenuSeparator className="tb-menu-sep" />}
              {sessions.map((session) => (
                <DropdownMenuItem
                  key={session.id}
                  className="tb-menu-row"
                  style={session.id === activeId ? { color: C.gold } : undefined}
                  onSelect={() => openSession(session.id)}
                >
                  <span className="min-w-0 flex-1 truncate">{session.title || "Untitled conversation"}</span>
                  {session.id === activeId ? <span aria-hidden="true">✓</span> : null}
                </DropdownMenuItem>
              ))}
              {activeId && <>
                <DropdownMenuSeparator className="tb-menu-sep" />
                <DropdownMenuItem disabled className="tb-menu-row"><Pin size={15} /> Pin <DropdownMenuShortcut className="tb-menu-hint">P</DropdownMenuShortcut></DropdownMenuItem>
                <DropdownMenuItem className="tb-menu-row" onSelect={() => { const session = sessions.find((item) => item.id === activeId); if (session) { setRenameTarget(session); setRenameTitle(session.title || ""); setRenameError(""); } }}><Pencil size={15} /> Rename <DropdownMenuShortcut className="tb-menu-hint">R</DropdownMenuShortcut></DropdownMenuItem>
                <DropdownMenuItem disabled className="tb-menu-row"><Share2 size={15} /> Share</DropdownMenuItem>
                <DropdownMenuItem disabled className="tb-menu-row"><Copy size={15} /> Copy link</DropdownMenuItem>
                <DropdownMenuItem disabled className="tb-menu-row"><Lock size={15} /> Lock</DropdownMenuItem>
                <DropdownMenuItem disabled className="tb-menu-row"><Folder size={15} /> Move to project</DropdownMenuItem>
                <DropdownMenuItem disabled className="tb-menu-row"><Archive size={15} /> Archive <DropdownMenuShortcut className="tb-menu-hint">A</DropdownMenuShortcut></DropdownMenuItem>
                <DropdownMenuSeparator className="tb-menu-sep" />
                <DropdownMenuItem className="tb-menu-row" variant="destructive" onSelect={() => removeSession(activeId)}><Trash2 size={15} /> Delete</DropdownMenuItem>
              </>}
            </DropdownMenuContent>
          </DropdownMenu>
          <Button type="button" variant="ghost" className="tb-ghost-action" onClick={newChat} title="New conversation" aria-label="New conversation">
            <Plus aria-hidden="true" /><span className="tb-ghost-label">New chat</span>
          </Button>
        </TopbarTitle>
        {quota?.remaining != null && quota.remaining > 0 && (
          <div style={{
            padding: "0 28px 8px",
            color: C.textMuted, fontSize: 12,
            display: "flex", alignItems: "center", gap: 10,
          }}>
            {quota.remaining} free chat message{quota.remaining === 1 ? "" : "s"} left this month
          </div>
        )}

        {quota?.remaining === 0 && (
          <div style={{
            padding: "0 28px 8px",
            color: "var(--destructive)", fontSize: 12,
            display: "flex", alignItems: "center", gap: 10,
          }}>
            {quota.trial_ended
              ? "Your free trial has ended — subscribe to keep chatting with your journal."
              : "You've used this month's free chat messages."}
            <button onClick={() => onNavigate?.("billing")} style={{
              background: "none", border: "none", color: C.gold,
              cursor: "pointer", fontFamily: "inherit", fontSize: 12, textDecoration: "underline",
            }}>{quota.trial_ended ? "subscribe" : "upgrade"}</button>
          </div>
        )}

        <div className="chat-messages" style={{ flex: 1, overflowY: "auto", padding: "24px 28px" }}>
          {messages.length === 0 && !loading && (
            <div style={{ maxWidth: 480, margin: "40px auto", textAlign: "center" }}>
              <h2 style={{ color: C.gold, fontStyle: "italic", fontWeight: 400, fontSize: 20, marginBottom: 10 }}>
                Chat with your journal
              </h2>
              <p style={{ color: C.textMuted, fontSize: 14, lineHeight: 1.6 }}>
                Ask anything — "what keeps coming up for me lately?",
                "how has my thinking on work changed?",
                "where do I contradict myself?"
              </p>
            </div>
          )}

          {messages.map((m, i) => (
            <div key={i} className="chat-bubble chat-message-row" style={{
              display: "flex", justifyContent: m.role === "user" ? "flex-end" : "flex-start",
              marginBottom: 14,
            }}>
              <div className="chat-message" style={{
                maxWidth: "70%", padding: "10px 16px", borderRadius: 6,
                background: m.role === "user" ? C.goldFaint : "color-mix(in srgb, var(--foreground) 4%, transparent)",
                border: `1px solid ${m.role === "user" ? C.border : "color-mix(in srgb, var(--foreground) 8%, transparent)"}`,
                color: C.text, fontSize: 14, lineHeight: 1.6, whiteSpace: "pre-wrap",
              }}>
                {m.content || (streaming && i === messages.length - 1
                  ? <span className="chat-cursor">▍</span>
                  : "…")}
                {m.cited_ids?.length > 0 && (
                  <div style={{ marginTop: 8, display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center", fontSize: 12, color: "var(--muted-foreground)" }}>
                    Entries it read:
                    {m.cited_ids.map((id, n) => (
                      <button key={id} type="button" onClick={() => onNavigate?.("journal", { entryId: id })}
                        style={{ background: "none", border: "1px solid var(--border)", borderRadius: 3, color: "var(--primary)", cursor: "pointer", padding: "2px 8px" }}>
                        {n + 1}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}

          {error && (
            <div style={{
              margin: "10px 0", padding: "8px 14px", borderRadius: 3,
              background: "color-mix(in srgb, var(--destructive) 8%, transparent)", border: "1px solid color-mix(in srgb, var(--destructive) 25%, transparent)",
              color: "var(--destructive)", fontSize: 13,
            }}>{error}</div>
          )}
          <div ref={bottomRef} />
        </div>

        {quota?.remaining === 0 ? (
          <div style={{
            display: "flex", alignItems: "center", justifyContent: "center", gap: 14,
            padding: "18px 28px",
          }}>
            <span style={{ color: C.textMuted, fontSize: 13 }}>
              {quota.trial_ended
                ? "Chat is paused until your subscription is active again."
                : "Chat is paused until next month, or upgrade for unlimited chat."}
            </span>
            <button onClick={() => onNavigate?.("billing")} style={{
              padding: "8px 18px", background: C.goldFaint, border: `1px solid ${C.border}`,
              borderRadius: 4, color: C.gold, fontFamily: "inherit", fontSize: 13, cursor: "pointer",
            }}>{quota.trial_ended ? "Update payment" : "Upgrade"}</button>
          </div>
        ) : (
          <form className="chat-composer" onSubmit={handleSend} style={{
            display: "flex", width: "100%", boxSizing: "border-box",
            padding: isMobile ? "12px 14px" : "16px 28px",
          }}>
            <div className="chat-composer-shell">
              <Textarea
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  e.target.style.height = "auto";
                  e.target.style.height = `${Math.min(e.target.scrollHeight, 180)}px`;
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder="Ask about your thinking…"
                rows={1}
                disabled={streaming}
                aria-label="Message"
                className="min-h-[26px] max-h-[180px] flex-1 resize-none border-0 rounded-none bg-transparent p-0 shadow-none outline-none ring-0 focus-visible:border-0 focus-visible:ring-0"
              />
              <Button
                className="chat-send-button"
                type="submit"
                disabled={streaming || !input.trim()}
                aria-label="Send message"
                title="Send message"
                size="icon-lg"
              >
                ↑
              </Button>
            </div>
          </form>
        )}
      </main>
      <RenameDialog
        open={!!renameTarget}
        onOpenChange={(open) => {
          if (!open && !renaming) {
            setRenameTarget(null);
            setRenameError("");
          }
        }}
        title="Rename conversation"
        description="Choose a clear name so you can find this conversation later."
        label="Name"
        inputLabel="Conversation name"
        placeholder="Conversation name"
        value={renameTitle}
        onChange={setRenameTitle}
        onSubmit={saveSessionRename}
        onCancel={() => setRenameTarget(null)}
        saving={renaming}
        error={renameError}
      />
    </div>
  );
}
