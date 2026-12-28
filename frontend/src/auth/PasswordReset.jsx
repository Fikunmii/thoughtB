import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";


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
    <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 24, background: "var(--background)", color: "var(--foreground)" }}>
      <form onSubmit={submit} style={{ width: "100%", maxWidth: 360, display: "grid", gap: 12 }}>
        <h1 className="font-editorial text-xl italic leading-snug">{token ? "Choose a new password" : "Reset your password"}</h1>
        {done ? (
          <p className="text-sm leading-relaxed">{token ? "Password changed. You can sign in now." : "If that email has an account, a reset link is on its way. Check spam too."}</p>
        ) : (
          <>
            <Input className="h-11" required autoFocus value={value} onChange={e => setValue(e.target.value)}
              type={token ? "password" : "email"} minLength={token ? 8 : undefined}
              aria-label={token ? "New password" : "Email"} placeholder={token ? "New password (8+ characters)" : "Your email"} />
            <Button type="submit" className="h-11" disabled={busy}>
              {busy ? "Please wait…" : token ? "Save password" : "Send reset link"}
            </Button>
          </>
        )}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="button" variant="ghost" className="h-11" onClick={onBack}>Back to sign in</Button>
      </form>
    </main>
  );
}
