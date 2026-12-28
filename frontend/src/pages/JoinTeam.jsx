import { useState, useEffect, useRef } from "react";
import { authFetch } from "../auth/authService";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";

export default function JoinTeam({ onDone }) {
  const hasInvite = Boolean(
    sessionStorage.getItem("tb_join_token") &&
    sessionStorage.getItem("tb_join_workspace")
  );
  const [status, setStatus] = useState(hasInvite ? "joining" : "error");
  const [msg, setMsg] = useState(
    hasInvite ? "" : "This invite link is incomplete. Ask for a new invite."
  );
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const token = sessionStorage.getItem("tb_join_token");
    const workspaceId = sessionStorage.getItem("tb_join_workspace");
    if (!token || !workspaceId) return;

    authFetch(`${API}/teams/${workspaceId}/join?token=${encodeURIComponent(token)}`, { method: "POST" })
      .then(async (r) => {
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Couldn't join the workspace.");
        setStatus("success");
        setMsg(data.message || "You've joined the workspace. Open Team Workspace to see it.");
      })
      .catch((e) => {
        setStatus("error");
        setMsg(e.message);
      });
  }, []);

  function finish() {
    sessionStorage.removeItem("tb_join_token");
    sessionStorage.removeItem("tb_join_workspace");
    onDone();
  }

  return (
    <main style={{ minHeight:"100dvh", display:"flex", alignItems:"center", justifyContent:"center", background:"#0d0d0d", padding:24 }}>
      <div style={{ textAlign:"center", maxWidth:400 }}>
        {status === "joining" ? (
          <p style={{ color:"#888", fontSize:15 }}>Joining workspace…</p>
        ) : (
          <>
            <h2 style={{ color: status === "success" ? "#e8d5a3" : "#e05c5c", fontSize:20, margin:"0 0 12px" }}>
              {status === "success" ? "You're in" : "Couldn't join"}
            </h2>
            <p style={{ color:"#888", fontSize:14, marginBottom:28 }}>{msg}</p>
            <button onClick={finish} style={{ padding:"10px 28px", background:"#c8a96e", border:"none", borderRadius:8, color:"#000", fontSize:14, fontWeight:600, cursor:"pointer" }}>
              Continue to ThoughtB
            </button>
          </>
        )}
      </div>
    </main>
  );
}
