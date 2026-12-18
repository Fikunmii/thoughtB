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
import { MoreHorizontal, Pencil, Trash2 } from "lucide-react";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";

const C = {
  bg: "#0f0e0b",
  gold: "#c8a96e",
  goldFaint: "rgba(200,169,110,0.1)",
  goldMuted: "rgba(200,169,110,0.5)",
  text: "#e8dcc8",
  textMuted: "rgba(232,220,200,0.5)",
  border: "rgba(180,140,80,0.18)",
  surface: "rgba(22,20,15,0.98)",
};

const css = `
  @keyframes chat-fade { from { opacity:0; transform:translateY(6px); } to { opacity:1; transform:translateY(0); } }
  @keyframes chat-blink { 0%,100% { opacity:1; } 50% { opacity:0; } }
  .chat-bubble { animation: chat-fade 0.2s ease; }
  .chat-session:hover { background: rgba(180,140,80,0.06) !important; }
  .chat-composer textarea::placeholder { color: rgba(232,220,200,0.3); }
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
    background:rgba(232,220,200,0.045);
    border:1px solid rgba(180,140,80,0.24);
    border-radius:24px;
    box-shadow:0 4px 24px rgba(0,0,0,0.12);
    transition:border-color .2s ease, box-shadow .2s ease, background .2s ease;
  }
  .chat-composer-shell:focus-within {
    border-color:rgba(200,169,110,0.58);
    background:rgba(232,220,200,0.06);
    box-shadow:0 0 0 3px rgba(200,169,110,0.055);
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
    color:#e8dcc8;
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
    border:1px solid rgba(200,169,110,0.4);
    border-radius:50%;
    background:rgba(200,169,110,0.14);
    color:#c8a96e;
    font-size:22px;
    line-height:1;
    cursor:pointer;
    transition:background .2s ease, transform .2s ease, opacity .2s ease;
  }
  .chat-send-button:not(:disabled):hover {
    background:rgba(200,169,110,0.28);
    transform:translateY(-1px);
  }
  .chat-send-button:disabled {
    opacity:.35;
    cursor:default;
  }
  .chat-layout button:focus-visible,
  .chat-layout textarea:focus-visible {
    outline:2px solid #c8a96e;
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
  const [mobileShowList, setMobileShowList] = useState(true);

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
    setMobileShowList(false);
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
      const s = sRes.ok ? await sRes.json() : [];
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

  async function newChat() {
    const r = await authFetch(`${API}/chat/sessions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "New conversation" }),
    });
    if (!r.ok) return;
    const s = await r.json();
    setSessions((prev) => [s, ...prev]);
    setActiveId(s.id);
    setMessages([]);
    setMobileShowList(false);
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
      {/* ── Session list ─────────────────────────────────────────────────── */}
      {(!isMobile || mobileShowList) && (
      <aside className="chat-sidebar" style={{
        width: isMobile ? "100%" : 240, flexShrink: 0, height: "100%", overflowY: "auto",
        borderRight: `1px solid ${C.border}`, background: C.surface,
      }}>
        <div style={{ padding: 14 }}>
          <button onClick={newChat} style={{
            width: "100%", padding: "9px 0", background: C.goldFaint,
            border: `1px solid ${C.border}`, borderRadius: 3,
            color: C.gold, fontFamily: "inherit", fontSize: 13,
            cursor: "pointer", letterSpacing: "0.04em",
          }}>+ New conversation</button>
        </div>
        {sessions.map((s) => (
          <div
            key={s.id}
            className="chat-session"
            data-active={s.id === activeId ? "true" : "false"}
            onClick={() => openSession(s.id)}
            style={{
              display: "flex", alignItems: "center", justifyContent: "space-between",
              gap: 8, padding: "10px 14px", cursor: "pointer",
              background: s.id === activeId ? "rgba(180,140,80,0.1)" : "none",
              borderLeft: s.id === activeId ? `2px solid ${C.gold}` : "2px solid transparent",
            }}
          >
            <span style={{
              color: s.id === activeId ? C.gold : C.textMuted, fontSize: 13,
              whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
            }}>{s.title}</span>
            <div className="chat-session-actions" onClick={(e) => e.stopPropagation()}>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label={`Actions for ${s.title || "conversation"}`}
                    title="Conversation actions"
                    onClick={(e) => e.stopPropagation()}
                    style={{
                      display: "grid", placeItems: "center", width: 30, height: 30,
                      border: "1px solid transparent", borderRadius: 6,
                      background: "transparent", color: C.textMuted,
                      cursor: "pointer", flexShrink: 0,
                    }}
                  >
                    <MoreHorizontal size={17} />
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
                    onSelect={() => {
                      setRenameTarget(s);
                      setRenameTitle(s.title || "");
                      setRenameError("");
                    }}
                  >
                    <Pencil size={15} /> Rename
                  </DropdownMenuItem>
                  <DropdownMenuSeparator className="bg-[#393328]" />
                  <DropdownMenuItem
                    className="cursor-pointer gap-2 text-red-400 focus:bg-red-950/40 focus:text-red-300"
                    onSelect={() => removeSession(s.id)}
                  >
                    <Trash2 size={15} /> Delete
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        ))}
        {!loading && sessions.length === 0 && (
          <div style={{ padding: "0 14px", color: C.textMuted, fontSize: 12 }}>
            No conversations yet.
          </div>
        )}
      </aside>
      )}

      {/* ── Conversation ─────────────────────────────────────────────────── */}
      {(!isMobile || !mobileShowList) && (
      <main className="chat-main" style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
        {isMobile && (
          <div style={{ padding: "8px 12px", borderBottom: `1px solid ${C.border}` }}>
            <button onClick={() => setMobileShowList(true)} style={{
              background: "none", border: `1px solid ${C.border}`, borderRadius: 3,
              color: C.gold, fontFamily: "inherit", fontSize: 12,
              cursor: "pointer", padding: "8px 14px", minHeight: 44,
            }}>← Conversations</button>
          </div>
        )}
        {quota?.remaining != null && quota.remaining > 0 && (
          <div style={{
            padding: "8px 24px", borderBottom: `1px solid ${C.border}`,
            color: C.textMuted, fontSize: 12,
            display: "flex", alignItems: "center", gap: 10,
          }}>
            {quota.remaining} free chat message{quota.remaining === 1 ? "" : "s"} left this month
          </div>
        )}

        {quota?.remaining === 0 && (
          <div style={{
            padding: "8px 24px", borderBottom: `1px solid ${C.border}`,
            color: "#e07070", fontSize: 12,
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
                background: m.role === "user" ? C.goldFaint : "rgba(232,220,200,0.04)",
                border: `1px solid ${m.role === "user" ? C.border : "rgba(232,220,200,0.08)"}`,
                color: C.text, fontSize: 14, lineHeight: 1.6, whiteSpace: "pre-wrap",
              }}>
                {m.content || (streaming && i === messages.length - 1
                  ? <span className="chat-cursor">▍</span>
                  : "…")}
              </div>
            </div>
          ))}

          {error && (
            <div style={{
              margin: "10px 0", padding: "8px 14px", borderRadius: 3,
              background: "rgba(224,112,112,0.08)", border: "1px solid rgba(224,112,112,0.25)",
              color: "#e07070", fontSize: 13,
            }}>{error}</div>
          )}
          <div ref={bottomRef} />
        </div>

        {quota?.remaining === 0 ? (
          <div style={{
            display: "flex", alignItems: "center", justifyContent: "center", gap: 14,
            padding: "18px 28px", borderTop: `1px solid ${C.border}`,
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
            borderTop: `1px solid ${C.border}`,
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
      )}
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
            <DialogTitle>Rename conversation</DialogTitle>
            <DialogDescription className="text-[#a69a85]">
              Choose a clear name so you can find this conversation later.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={saveSessionRename} className="space-y-4">
            <input
              autoFocus
              maxLength={80}
              value={renameTitle}
              onChange={(e) => setRenameTitle(e.target.value)}
              placeholder="Conversation name"
              aria-label="Conversation name"
              className="h-10 w-full rounded-md border border-[#393328] bg-[#100f0c] px-3 text-sm text-[#e8dcc8] outline-none focus:border-[#c8a96e]"
            />
            {renameError && <p className="text-sm text-red-400">{renameError}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" disabled={renaming}
                onClick={() => setRenameTarget(null)}>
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
