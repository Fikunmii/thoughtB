import { useState } from "react";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";


const field = { padding: "10px 12px", background: "var(--card)", color: "var(--foreground)", border: "1px solid var(--input)", borderRadius: 4, fontSize: 15 };

export default function PasswordReset({ token, onBack }) {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`${API}/auth/${token ? "reset" : "forgot"}-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(token ? { token, password: value } : { email: value }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(typeof data.detail === "string" ? data.detail : "Check what you typed and try again.");
      }
      setDone(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 24, background: "var(--background)", color: "var(--foreground)" }}>
      <form onSubmit={submit} style={{ width: "100%", maxWidth: 360, display: "grid", gap: 12 }}>
        <h1 style={{ fontSize: 22, margin: 0 }}>{token ? "Choose a new password" : "Reset your password"}</h1>
        {done ? (
          <p>{token ? "Password changed. You can sign in now." : "If that email has an account, a reset link is on its way. Check spam too."}</p>
        ) : (
          <>
            <input style={field} required autoFocus value={value} onChange={e => setValue(e.target.value)}
              type={token ? "password" : "email"} minLength={token ? 8 : undefined}
              aria-label={token ? "New password" : "Email"} placeholder={token ? "New password (8+ characters)" : "Your email"} />
            <button type="submit" disabled={busy} style={{ ...field, background: "var(--primary)", color: "var(--primary-foreground)", cursor: "pointer" }}>
              {busy ? "Please wait…" : token ? "Save password" : "Send reset link"}
            </button>
          </>
        )}
        {error && <p role="alert" style={{ color: "var(--destructive)", margin: 0 }}>{error}</p>}
        <button type="button" onClick={onBack} style={{ background: "none", border: "none", color: "var(--muted-foreground)", cursor: "pointer" }}>Back to sign in</button>
      </form>
    </div>
  );
}
