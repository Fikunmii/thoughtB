import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";
const NAMES = { google: "Google", microsoft: "Microsoft" };

export default function SocialSignIn() {
  const [providers, setProviders] = useState([]);
  useEffect(() => {
    fetch(`${API}/auth/oauth/providers`)
      .then(res => (res.ok ? res.json() : { providers: [] }))
      .then(data => setProviders(data.providers))
      .catch(() => setProviders([]));
  }, []);
  if (!providers.length) return null;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        <span className="h-px flex-1 bg-border" />or continue with<span className="h-px flex-1 bg-border" />
      </div>
      <div className="flex gap-3">
        {providers.map(p => (
          <Button key={p} type="button" variant="outline" className="h-11 flex-1"
            onClick={() => window.location.assign(`${API}/auth/oauth/${p}/start`)}>
            {NAMES[p]}
          </Button>
        ))}
      </div>
    </div>
  );
}
