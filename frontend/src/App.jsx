import { Icon } from "./components/nav-icons";
import { useState, useEffect, useCallback, useRef, lazy, Suspense } from "react";
import Auth from "./auth/Auth";
import { AuthStorage, authFetch } from "./auth/authService";
import { ErrorBoundary, ConnectionBanner } from "./components/ErrorBoundary";
import { useIsMobile } from "./hooks/useIsMobile";
import SplitPane from "./components/SplitPane";
import AccountMenu from "./components/AccountMenu";
import { Tooltip } from "./components/ui/tooltip";
import { TopbarSlotContext } from "./components/topbar-context";
import { WORKSPACE_TABS, isAdminRole } from "./components/workspace-tabs";

// ── Lazy-loaded views ─────────────────────────────────────────────────────────

const Dashboard = lazy(() => import("./pages/Dashboard"));
const ThoughtBiography = lazy(() => import("./views/ThoughtBiography"));
const People = lazy(() => import("./views/People"));
const ThoughtGraph = lazy(() => import("./views/ThoughtGraph"));
const ContradictionWorkflow = lazy(() => import("./views/ContradictionWorkflow"));
const ConceptDriftTimeline = lazy(() => import("./views/ConceptDriftTimeline"));
const BiographyDocument = lazy(() => import("./views/BiographyDocument"));

const Search = lazy(() => import("./pages/Search"));
const Memory = lazy(() => import("./pages/Memory"));
const VoiceTest = lazy(() => import("./views/VoiceTest"));
const Export = lazy(() => import("./pages/Export"));

const InfluenceTrees = lazy(() => import("./views/InfluenceTrees"));
const TemporalPlayback = lazy(() => import("./views/TemporalPlayback"));

const Reminders = lazy(() => import("./pages/Reminders"));
const TherapistMode = lazy(() => import("./pages/TherapistMode"));
const DigestSettings = lazy(() => import("./pages/DigestSettings"));
const ImportHistory = lazy(() => import("./pages/ImportHistory"));
const EmailCapture = lazy(() => import("./pages/EmailCapture"));

const Billing = lazy(() => import("./pages/Billing"));
const Settings = lazy(() => import("./pages/Settings"));
const SETTINGS_IDS = ["settings", "billing", "import", "export", "share", "digest", "email"];
const TeamWorkspace = lazy(() => import("./pages/TeamWorkspace"));

const ChatPage = lazy(() => import("./pages/ChatPage"));

import { requestTrialPrompt } from "./components/plans";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";

const APP_SHELL_STYLES = `
  .tb-sidebar-shell {
    border-right: 1px solid rgba(180,140,80,0.12);
    box-shadow: 8px 0 28px rgba(0,0,0,0.12);
    isolation: isolate;
  }
  .tb-nav-item {
    border-radius: 0 7px 7px 0 !important;
    margin-right: 8px;
    width: calc(100% - 8px) !important;
    outline: none;
  }
  .tb-nav-item:hover:not([data-active="true"]) {
    background: rgba(200,169,110,0.065) !important;
    color: rgba(232,220,200,0.88) !important;
  }
  .tb-menu-item { outline: none; border-radius: 8px !important; transition: background 120ms ease, color 120ms ease; }
  .tb-menu-item:hover:not([data-active="true"]), .tb-menu-item:focus-visible { background: rgba(200,169,110,0.08) !important; color: rgba(232,220,200,0.92) !important; }
  .tb-account-trigger { outline: none; }
  .tb-account-trigger:hover { background: rgba(200,169,110,0.06) !important; }
  .tb-account-trigger:focus-visible { outline: 2px solid rgba(200,169,110,0.75); outline-offset: -2px; }
  .tb-nav-item:focus-visible,
  .tb-shell-control:focus-visible,
  .tb-quick-link:focus-visible {
    outline: 2px solid rgba(200,169,110,0.75);
    outline-offset: -2px;
  }
  .tb-topbar-shell {
    backdrop-filter: blur(14px);
    -webkit-backdrop-filter: blur(14px);
  }
  .tb-shell-control {
    transition: background 160ms ease, border-color 160ms ease, color 160ms ease;
  }
  .tb-shell-control:hover {
    background: rgba(200,169,110,0.08) !important;
    border-color: rgba(200,169,110,0.48) !important;
  }
  .tb-quick-link { transition: color 160ms ease, border-color 160ms ease; }
  .tb-quick-link:hover { color: #e8dcc8 !important; border-bottom-color: rgba(200,169,110,0.55) !important; }
  .tb-drawer-backdrop { animation: tb-drawer-fade 180ms ease both; }
  @keyframes tb-drawer-fade { from { opacity: 0; } to { opacity: 1; } }
  @media (max-width: 768px) {
    .tb-sidebar-shell { border-right: 1px solid rgba(200,169,110,0.22); }
  }
  @media (prefers-reduced-motion: reduce) {
    .tb-nav-item, .tb-menu-item, .tb-shell-control, .tb-quick-link, .tb-drawer-backdrop { transition: none !important; animation: none !important; }
  }
`;

// ── Navigation config ─────────────────────────────────────────────────────────

const NAV = [
  { id: "home", label: "Home", icon: "home", shortcut: "H", group: "main" },
  { id: "billing", label: "Upgrade", icon: "upgrade", shortcut: "U", group: "account" },
  { id: "journal", label: "Journal", icon: "journal", shortcut: "J", group: "main" },
  { id: "chat", label: "Chat", icon: "chat", shortcut: "K", group: "main" },
  { id: "people", label: "People", icon: "people", shortcut: "P", group: "main" },
  { id: "graph", label: "Graph", icon: "graph", shortcut: "G", group: "explore" },
  { id: "influence", label: "Influence Trees", icon: "influence", shortcut: "I", group: "explore" },
  { id: "temporal", label: "Time Travel", icon: "temporal", shortcut: "T", group: "explore" },
  { id: "contradictions", label: "Contradictions", icon: "contradictions", shortcut: "C", group: "reflect" },
  { id: "drift", label: "Concept Drift", icon: "drift", shortcut: "D", group: "reflect" },
  { id: "biography", label: "Biography", icon: "biography", shortcut: "B", group: "reflect" },
  { id: "memory", label: "Memory", icon: "memory", shortcut: "M", group: "reflect" },
  { id: "voicetest", label: "Voice Test", icon: "voicetest", shortcut: null, group: "reflect" },
  { id: "search", label: "Search", icon: "search", shortcut: "S", group: "tools" },
  { id: "reminders", label: "Reminders", icon: "reminders", shortcut: "R", group: "tools" },
  { id: "export", label: "Export", icon: "export", shortcut: "E", group: "account" },
  { id: "share", label: "Shared Access", icon: "share", shortcut: null, group: "account" },
  { id: "email", label: "Email Capture", icon: "email", shortcut: null, group: "account" },
  { id: "settings", label: "Settings", icon: "settings", shortcut: null, group: "account" },
  { id: "team", label: "Workspace", icon: "team", shortcut: null, group: "account" },
  { id: "digest", label: "Weekly Digest", icon: "digest", shortcut: null, group: "account" },
  { id: "import", label: "Import Data", icon: "import", shortcut: null, group: "account" },
];

const GROUPS = [
  { id: "workspace", label: "Workspace" },
  { id: "main", label: "Main" },
  { id: "explore", label: "Explore" },
  { id: "reflect", label: "Reflect" },
  { id: "tools", label: "Tools" },
];

function viewFromPath() {
  const segment = window.location.pathname.split("/").filter(Boolean)[0];

  if (!segment || segment === "app") return "home";
  return NAV.some((item) => item.id === segment) ? segment : "home";
}

function pathForView(viewId) {
  return viewId === "home" ? "/" : `/${viewId}`;
}

function teamTabFromPath() {
  const segments = window.location.pathname.split("/").filter(Boolean);
  return segments[0] === "team" && WORKSPACE_TABS.some((item) => item.tab === segments[1])
    ? segments[1]
    : "overview";
}

// ── View router ────────────────────────────────────────────────────────────────

function ViewRouter({ view, user, onNavigate, team, teamOnly, params }) {
  const props = { user, onNavigate, params };

  if (SETTINGS_IDS.includes(view)) {
    return <Settings section={view} teamOnly={teamOnly} {...props} />;
  }

  switch (view) {
    case "home":
      return <Dashboard {...props} />;

    case "journal":
      return <ThoughtBiography {...props} />;

    case "chat":
      return <ChatPage {...props} />;

    case "people":
      return <People {...props} />;

    case "graph":
      return <ThoughtGraph {...props} />;

    case "influence":
      return <InfluenceTrees {...props} />;

    case "temporal":
      return <TemporalPlayback {...props} />;

    case "contradictions":
      return <ContradictionWorkflow {...props} />;

    case "drift":
      return <ConceptDriftTimeline {...props} />;

    case "biography":
      return <BiographyDocument {...props} />;

    case "search":
      return <Search {...props} />;

    case "memory":
      return <Memory {...props} />;

    case "voicetest":
      return <VoiceTest />;

    case "reminders":
      return <Reminders {...props} />;

    case "team":
      return <TeamWorkspace {...props} {...team} />;

    default:
      return <Dashboard {...props} />;
  }
}

// ── Main App ──────────────────────────────────────────────────────────────────

export default function App() {
  const [authed, setAuthed] = useState(AuthStorage.isLoggedIn());
  const [user, setUser] = useState(AuthStorage.getUser());

  const [activeView, setActiveView] = useState(() => {
    const params = new URLSearchParams(window.location.search);

    if (params.get("subscribed") === "true") {
      params.delete("subscribed");
      params.delete("plan");
      params.delete("session_id");
      const query = params.toString();
      window.history.replaceState(
        {},
        "",
        `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`
      );
      sessionStorage.removeItem("tb_launch_view");
      return "home";
    }

    const routeView = viewFromPath();
    const launchView = sessionStorage.getItem("tb_launch_view");
    sessionStorage.removeItem("tb_launch_view");

    if (routeView !== "home") return routeView;
    if (NAV.some((item) => item.id === launchView)) return launchView;

    return "home";
  });

  const [subBanner, setSubBanner] = useState(() => {
    const params = new URLSearchParams(window.location.search);

    return params.get("subscribed") === "true"
      ? params.get("plan")
      : null;
  });

  const [sub, setSub] = useState(null);
  const [workspaces, setWorkspaces] = useState(null);
  const [activeWsId, setActiveWsId] = useState(() => {
    try {
      return localStorage.getItem("tb-active-workspace");
    } catch {
      return null;
    }
  });
  const [teamTab, setTeamTab] = useState(() => teamTabFromPath());
  const [createSignal, setCreateSignal] = useState(0);
  const [collapsed, setCollapsed] = useState(false);
  const sidebarRef = useRef(null);
  const [topbarSlot, setTopbarSlot] = useState(null);
  const [peek, setPeek] = useState(null); // view id the hover-peek was opened on
  const peekTimer = useRef(null);
  const peekMenuOpen = useRef(false);
  const toggleSidebar = () => {
    const panel = sidebarRef.current;
    if (!panel) return;
    if (panel.isCollapsed()) panel.expand();
    else panel.collapse();
  };
  const [connected, setConnected] = useState(true);

  const [stats, setStats] = useState({
    entries: 0,
    concepts: 0,
    contradictions: 0,
  });

  const [badgeCounts, setBadgeCounts] = useState({
    contradictions: 0,
  });

  const isMobile = useIsMobile();
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Keep the selected workspace valid without a corrective state update.
  const effectiveActiveWsId = workspaces?.length
    ? (workspaces.some((w) => w.id === activeWsId)
        ? activeWsId
        : workspaces[0].id)
    : activeWsId;

  useEffect(() => {
    if (document.getElementById("tb-app-shell-styles")) return;
    const style = document.createElement("style");
    style.id = "tb-app-shell-styles";
    style.textContent = APP_SHELL_STYLES;
    document.head.appendChild(style);
  }, []);

  // Close the drawer when the viewport crosses into desktop mode.
  useEffect(() => {
    const mediaQuery = window.matchMedia("(max-width: 768px)");
    const handleBreakpointChange = (event) => {
      if (!event.matches) setDrawerOpen(false);
    };

    mediaQuery.addEventListener
      ? mediaQuery.addEventListener("change", handleBreakpointChange)
      : mediaQuery.addListener(handleBreakpointChange);

    return () => {
      mediaQuery.removeEventListener
        ? mediaQuery.removeEventListener("change", handleBreakpointChange)
        : mediaQuery.removeListener(handleBreakpointChange);
    };
  }, []);

  // ── Health check ────────────────────────────────────────────────────────────

  useEffect(() => {
    async function checkHealth() {
      try {
        const res = await fetch(`${API}/health`, {
          signal: AbortSignal.timeout(3000),
        });

        setConnected(res.ok);
      } catch {
        setConnected(false);
      }
    }

    checkHealth();

    const id = setInterval(checkHealth, 30000);

    return () => clearInterval(id);
  }, []);

  // ── Load graph stats ────────────────────────────────────────────────────────

  useEffect(() => {
    if (!authed) return;

    authFetch(`${API}/dashboard`)
      .then((r) => r.json())
      .then((d) => {
        if (d.stats) {
          setStats(d.stats);

          setBadgeCounts({
            contradictions:
              d.stats.contradictions - (d.stats.resolved || 0),
          });
        }
      })
      .catch(() => {});
  }, [authed, activeView]);

  // ── Subscription status ─────────────────────────────────────────────────────

  useEffect(() => {
    if (!authed) return;

    authFetch(`${API}/subscription/status`)
      .then((r) => r.json())
      .then(setSub)
      .catch(() => {});
  }, [authed, activeView]);

  // ── Workspaces ──────────────────────────────────────────────────────────────

  const loadWorkspaces = useCallback(() => {
    authFetch(`${API}/teams/me`)
      .then((r) => (r.ok ? r.json() : []))
      .then((rows) => setWorkspaces(Array.isArray(rows) ? rows : []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!authed) return;
    loadWorkspaces();
  }, [authed, activeView, loadWorkspaces]);

  useEffect(() => {
    try {
      if (effectiveActiveWsId) {
        localStorage.setItem("tb-active-workspace", effectiveActiveWsId);
      }
    } catch {
      /* storage unavailable */
    }
  }, [effectiveActiveWsId]);

  const [navParams, setNavParams] = useState(null);

  const navigate = useCallback((viewId, params) => {
    if (!NAV.some((item) => item.id === viewId)) return;

    const nextPath = pathForView(viewId);

    if (window.location.pathname !== nextPath) {
      window.history.pushState({ view: viewId }, "", nextPath);
    }

    setNavParams(params || null);
    setActiveView(viewId);
    setDrawerOpen(false);
  }, []);

  const handleTeamTabChange = useCallback((tab) => {
    setTeamTab(tab);
    const nextPath = tab === "overview" ? "/team" : `/team/${tab}`;

    if (window.location.pathname !== nextPath) {
      window.history.pushState({ view: "team", tab }, "", nextPath);
    }
  }, []);

  // Keep the rendered view and selected team tab in sync with browser history.
  useEffect(() => {
    const handlePopState = () => {
      const nextView = viewFromPath();
      setNavParams(null);
      setActiveView(nextView);
      if (nextView === "team") setTeamTab(teamTabFromPath());
      setDrawerOpen(false);
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  // ── Keyboard shortcuts ──────────────────────────────────────────────────────

  useEffect(() => {
    function handleKey(e) {
      if (
        e.target.tagName === "INPUT" ||
        e.target.tagName === "TEXTAREA"
      ) {
        return;
      }

      if (e.key === "[") {
        toggleSidebar();
        return;
      }

      const nav = NAV.find(
        (n) => n.shortcut && n.shortcut === e.key.toUpperCase()
      );

      if (nav) navigate(nav.id);
    }

    window.addEventListener("keydown", handleKey);

    return () => window.removeEventListener("keydown", handleKey);
  }, [navigate]);

  function handleAuthenticated(u) {
    setUser(u);
    setAuthed(true);
  }

  function handleLogout() {
    try {
      localStorage.removeItem("tb-active-workspace");
    } catch {
      /* ignore */
    }
    AuthStorage.clear();
    setAuthed(false);
    setUser(null);
  }

  if (!authed) {
    return <Auth onAuthenticated={handleAuthenticated} />;
  }

  // Invited members with no plan of their own only see the team workspace.
  // Past subscribers (trial_eligible false) keep read access to their journal.
  const teamOnly = !!(sub?.team_member && !sub.subscribed && sub.trial_eligible !== false);
  const allowed = (id) => !teamOnly || id === "team" || id === "billing" || id === "settings";
  const view = allowed(activeView) ? activeView : "team";
  const activeWs = (workspaces || []).find(
    (w) => w.id === effectiveActiveWsId
  ) || (workspaces || [])[0] || null;
  const wsRole = activeWs?.role;

  // Sidebar entries for a workspace-only member (everyone else reaches these from the account menu).
  const wsNavItems = WORKSPACE_TABS.filter((t) => !t.adminOnly || isAdminRole(wsRole)).map((t) => ({
    id: `ws-${t.tab}`,
    tab: t.tab,
    label: t.label,
    icon: t.icon,
    shortcut: null,
    group: "workspace",
  }));

  const openWorkspace = (tab = "overview") => {
    setTeamTab(tab);
    navigate("team");
  };
  const selectWorkspace = (id) => {
    setActiveWsId(id);
    openWorkspace("overview");
  };
  const currentNav =
    view === "team" && activeWs
      ? { icon: "workspace", label: activeWs.name }
      : SETTINGS_IDS.includes(view)
        ? NAV.find((n) => n.id === "settings")
        : NAV.find((n) => n.id === view);

  // On mobile the sidebar becomes a full off-canvas drawer.
  const sidebarCollapsed = false; // the old icon rail is gone: the sidebar is either open or fully hidden

  const openPeek = () => {
    window.clearTimeout(peekTimer.current);
    setPeek(view);
  };
  const schedulePeekClose = () => {
    window.clearTimeout(peekTimer.current);
    peekTimer.current = window.setTimeout(() => {
      if (!peekMenuOpen.current) setPeek(null);
    }, 200);
  };
  const showPeek = !isMobile && collapsed && peek === view;

  const sidebarEl = (

      <div
        className="tb-sidebar-shell"
        style={{
          width: "100%",
          flexShrink: 0,
          height: "100%",
          background: "rgba(12,11,9,0.98)",
          display: "flex",
          flexDirection: "column",
          transition: isMobile ? "left 0.25s ease" : "none",
          overflow: "hidden",

          ...(isMobile
            ? {
                position: "fixed",
                top: 0,
                left: drawerOpen ? 0 : -260,
                zIndex: 200,
                width: 240,
                boxShadow: drawerOpen
                  ? "12px 0 40px rgba(0,0,0,0.55)"
                  : "none",
                paddingTop: "env(safe-area-inset-top, 0px)",
              }
            : null),
        }}
      >
        {/* Logo */}

        <div
          style={{
            padding: sidebarCollapsed ? "18px 0" : "20px 18px",
            borderBottom: "1px solid rgba(180,140,80,0.15)",
            display: "flex",
            alignItems: "center",
            justifyContent: sidebarCollapsed ? "center" : "space-between",
            flexShrink: 0,
          }}
        >
          {!sidebarCollapsed && (
            <div>
              <div
                style={{
                  color: "#c8a96e",
                  fontSize: 13,
                  fontStyle: "italic",
                  letterSpacing: "0.06em",
                }}
              >
                Thought Biography
              </div>

              <div
                style={{
                  color: "var(--muted-foreground)",
                  fontSize: 10,
                  letterSpacing: "0.1em",
                  marginTop: 2,
                }}
              >
                {user?.display_name}
              </div>
            </div>
          )}

          <Tooltip label={isMobile ? "Close menu" : collapsed ? "Open sidebar" : "Close sidebar"} shortcut={isMobile ? undefined : "["}>
          <button
            type="button"
            aria-label={isMobile ? "Close menu" : collapsed ? "Open sidebar" : "Close sidebar"}
            onClick={() =>
              isMobile
                ? setDrawerOpen(false)
                : (toggleSidebar(), setPeek(null))
            }
            style={{
              background: "none",
              border: "none",
              color: "var(--muted-foreground)",
              fontSize: isMobile ? 20 : 14,
              cursor: "pointer",
              padding: "4px 6px",
              borderRadius: 2,
              minWidth: isMobile ? 44 : "auto",
              minHeight: isMobile ? 44 : "auto",
            }}
          >
            <Icon name={isMobile ? "close" : collapsed ? "sidebar-open" : "sidebar-close"} size={isMobile ? 22 : 18} />
          </button>
          </Tooltip>
        </div>

        {/* Nav groups */}

        <div
          style={{
            flex: 1,
            overflowY: "auto",
            scrollbarWidth: "none",
            msOverflowStyle: "none",
            padding: sidebarCollapsed ? "8px 0" : "8px 0",
          }}
        >
          {GROUPS.map((group) => {
            const items =
              group.id === "workspace"
                ? teamOnly
                  ? wsNavItems
                  : []
                : NAV.filter((n) => n.group === group.id && allowed(n.id));
            if (!items.length) return null;

            return (
              <div key={group.id} style={{ marginBottom: 4 }}>
                {!sidebarCollapsed && (
                  <div
                    style={{
                      padding: "10px 18px 4px",
                      color: "var(--muted-foreground)",
                      fontSize: 9,
                      letterSpacing: "0.18em",
                      textTransform: "uppercase",
                    }}
                  >
                    {group.label}
                  </div>
                )}

                {items.map((item) => {
                  const active = item.tab
                    ? view === "team" && teamTab === item.tab
                    : view === item.id;
                  const badge = badgeCounts[item.id];

                  return (
                    <button
                      className="tb-nav-item"
                      data-active={active ? "true" : "false"}
                      aria-current={active ? "page" : undefined}
                      key={item.id}
                      onClick={() => (item.tab ? openWorkspace(item.tab) : navigate(item.id))}
                      title={
                        sidebarCollapsed
                          ? `${item.label}${
                              item.shortcut ? ` (${item.shortcut})` : ""
                            }`
                          : ""
                      }
                      style={{
                        display: "flex",
                        alignItems: "center",
                        width: "100%",
                        padding: sidebarCollapsed ? "10px 0" : "9px 18px",
                        minHeight: 44,
                        justifyContent: sidebarCollapsed
                          ? "center"
                          : "flex-start",
                        gap: 12,
                        background: active
                          ? "rgba(180,140,80,0.12)"
                          : "none",
                        border: "none",
                        borderLeft: active
                          ? "2px solid #c8a96e"
                          : "2px solid transparent",
                        color: active
                          ? "#c8a96e"
                          : "var(--muted-foreground)",
                        fontSize: sidebarCollapsed ? 15 : 13,
                        cursor: "pointer",
                        fontFamily: "inherit",
                        transition: "all 0.15s",
                        position: "relative",
                      }}
                    >
                      <Icon name={item.icon} size={sidebarCollapsed ? 20 : 18} />

                      {!sidebarCollapsed && (
                        <>
                          <span style={{ flex: 1, textAlign: "left" }}>
                            {item.label}
                          </span>

                          {item.shortcut && (
                            <span
                              style={{
                                fontSize: 9,
                                letterSpacing: "0.1em",
                                color: "var(--muted-foreground)",
                                border: "1px solid rgba(180,140,80,0.15)",
                                padding: "1px 4px",
                                borderRadius: 2,
                              }}
                            >
                              {item.shortcut}
                            </span>
                          )}

                          {badge > 0 && (
                            <span
                              style={{
                                background: "rgba(224,112,112,0.2)",
                                border: "1px solid rgba(224,112,112,0.35)",
                                color: "#e07070",
                                fontSize: 9,
                                padding: "1px 5px",
                                borderRadius: 8,
                              }}
                            >
                              {badge}
                            </span>
                          )}
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>

        {/* Bottom: stats + connection + logout */}

        <div
          style={{
            borderTop: "1px solid rgba(180,140,80,0.15)",
            flexShrink: 0,
            paddingBottom: isMobile
              ? "env(safe-area-inset-bottom, 0px)"
              : 0,
          }}
        >
          {!sidebarCollapsed && (
            <div style={{ padding: "12px 18px" }}>
              <div style={{ display: "flex", gap: 16, marginBottom: 10 }}>
                {[["entries", stats.entries], ["concepts", stats.concepts]].map(
                  ([k, v]) => (
                    <div key={k}>
                      <div
                        style={{
                          color: "#c8a96e",
                          fontSize: 16,
                          fontStyle: "italic",
                        }}
                      >
                        {v}
                      </div>

                      <div
                        style={{
                          color: "var(--muted-foreground)",
                          fontSize: 9,
                          letterSpacing: "0.1em",
                          textTransform: "uppercase",
                        }}
                      >
                        {k}
                      </div>
                    </div>
                  )
                )}
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  marginBottom: 8,
                }}
              >
                <div
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: "50%",
                    background: connected ? "#6aba6a" : "#e07070",
                  }}
                />

                <span
                  style={{
                    color: "var(--muted-foreground)",
                    fontSize: 10,
                  }}
                >
                  {connected ? "Connected" : "Offline"}
                </span>
              </div>
            </div>
          )}

          <AccountMenu
            user={user}
            sub={sub}
            workspaces={workspaces}
            activeWorkspaceId={activeWs?.id}
            activeView={view}
           
            teamOnly={teamOnly}
            collapsed={sidebarCollapsed}
            onOpenView={navigate}
            onOpenWorkspace={openWorkspace}
            onSelectWorkspace={selectWorkspace}
            onCreateWorkspace={() => {
              setCreateSignal((n) => n + 1);
              openWorkspace("overview");
            }}
            onLogout={handleLogout}
            onOpenChange={(isOpen) => {
              const wasOpen = peekMenuOpen.current;
              peekMenuOpen.current = isOpen;
              if (wasOpen && !isOpen) schedulePeekClose();
            }}
          />
        </div>
      </div>
  );

  return (
    <div
      style={{
        display: "flex",
        height: "100dvh",
        width: "100vw",
        background: "#0f0e0b",
        overflow: "hidden",
        fontFamily: "var(--font-sans)",
        color: "#e8dcc8",
      }}
    >
      {/* ── Mobile drawer backdrop ─────────────────────────────────────────── */}

      {isMobile && drawerOpen && (
        <div
          className="tb-drawer-backdrop"
          onClick={() => setDrawerOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.55)",
            zIndex: 190,
          }}
        />
      )}

      {/* ── Hidden sidebar: icon at top-left, hover to peek, click to open ───── */}

      {!isMobile && collapsed && (
        <>
          {!showPeek && (
            <button
              type="button"
              aria-label="Open sidebar"
              className="tb-shell-control"
              onClick={() => {
                toggleSidebar();
                setPeek(null);
              }}
              onPointerEnter={(e) => e.pointerType === "mouse" && openPeek()}
              onPointerLeave={schedulePeekClose}
              style={{
                position: "fixed",
                top: 8,
                left: 12,
                zIndex: 210,
                width: 36,
                height: 36,
                display: "grid",
                placeItems: "center",
                background: "none",
                border: "none",
                borderRadius: 8,
                color: "rgba(200,169,110,0.7)",
                cursor: "pointer",
              }}
            >
              <Icon name="sidebar-open" size={18} />
            </button>
          )}
          {showPeek && (
            <div
              onPointerEnter={() => window.clearTimeout(peekTimer.current)}
              onPointerLeave={schedulePeekClose}
              style={{
                position: "fixed",
                top: 0,
                left: 0,
                bottom: 0,
                width: 260,
                zIndex: 205,
                boxShadow: "12px 0 40px rgba(0,0,0,0.55)",
                animation: "tb-drawer-fade 160ms ease both",
              }}
            >
              {sidebarEl}
            </div>
          )}
        </>
      )}

      {/* ── Sidebar ────────────────────────────────────────────────────────── */}

      <SplitPane
        id="app-v2"
        disabled={isMobile}
        defaultSize={220}
        minSize={180}
        maxSize={360}
        collapsedSize={0}
        panelRef={sidebarRef}
        onCollapsedChange={setCollapsed}
        left={collapsed && !isMobile ? null : sidebarEl}
      >
      {/* ── Main content area ──────────────────────────────────────────────── */}

      <div
        style={{
          flex: 1,
          minWidth: 0,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        {/* Topbar */}

        <div
          className="tb-topbar-shell"
          style={{
            height: isMobile
              ? "calc(52px + env(safe-area-inset-top, 0px))"
              : 52,
            flexShrink: 0,
            padding: isMobile ? "0 10px" : "0 28px",
            paddingLeft: !isMobile && collapsed ? 64 : undefined,
            paddingTop: isMobile
              ? "env(safe-area-inset-top, 0px)"
              : 0,
            borderBottom: isMobile ? "1px solid rgba(180,140,80,0.15)" : "none",
            background: isMobile ? "rgba(12,11,9,0.7)" : "transparent",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
            minWidth: 0,
          }}
        >
          {isMobile && (
            <button
              className="tb-shell-control"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
              aria-expanded={drawerOpen}
              style={{
                background: "none",
                border: "1px solid rgba(180,140,80,0.25)",
                borderRadius: 3,
                color: "#c8a96e",
                fontSize: 16,
                cursor: "pointer",
                width: 40,
                height: 40,
                flexShrink: 0,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Icon name="menu" size={20} />
            </button>
          )}

          <div
            ref={setTopbarSlot}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              minWidth: 0,
              overflow: isMobile ? "hidden" : "visible",
            }}
          >
            {/* The page title shows on phones only; on desktop the sidebar already says where you are. */}
            {isMobile && (
              <>
                <span style={{ color: "#c8a96e", display: "grid", placeItems: "center", flexShrink: 0 }}>
                  <Icon name={currentNav?.icon} size={18} />
                </span>

                <span
                  style={{
                    color: "#c8a96e",
                    fontSize: 15,
                    fontStyle: "italic",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {currentNav?.label}
                </span>
              </>
            )}
          </div>

          {/* Quick-nav pills */}

          {!isMobile && (
            <div style={{ display: "flex", gap: 16 }}>
              {NAV.filter((n) => n.group === "main" && allowed(n.id)).map((n) => (
                <button
                  className="tb-quick-link"
                  aria-current={view === n.id ? "page" : undefined}
                  key={n.id}
                  onClick={() => navigate(n.id)}
                  style={{
                    background: "none",
                    border: "none",
                    color:
                      view === n.id
                        ? "#c8a96e"
                        : "var(--muted-foreground)",
                    fontSize: 12,
                    cursor: "pointer",
                    fontFamily: "inherit",
                    letterSpacing: "0.08em",
                    borderBottom:
                      view === n.id
                        ? "1px solid #c8a96e"
                        : "1px solid transparent",
                    padding: "2px 0",
                  }}
                >
                  {n.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Subscription banner */}

        {sub && sub.subscribed === false && !teamOnly && (
          <div
            style={{
              flexShrink: 0,
              padding: "9px 16px",
              textAlign: "center",
              background: "rgba(200,169,110,0.08)",
              borderBottom: "1px solid rgba(200,169,110,0.2)",
              color: "#c8a96e",
              fontSize: 13,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 12,
              flexWrap: "wrap",
            }}
          >
            {["past_due", "unpaid"].includes(sub.status) && sub.plan !== "free"
              ? "Your last payment didn't go through — update your card to keep using Thought Biography."
              : sub.trial_eligible === false
                ? "Your subscription isn't active — subscribe to keep journaling."
                : "You're in read-only mode — start your 14-day free trial to journal and use AI features."}

            <button
              onClick={() =>
                requestTrialPrompt(
                  ["past_due", "unpaid"].includes(sub.status) &&
                    sub.plan !== "free"
                    ? "payment_failed"
                    : "subscription_required"
                )
              }
              style={{
                background: "rgba(200,169,110,0.15)",
                border: "1px solid rgba(200,169,110,0.5)",
                borderRadius: 3,
                color: "#c8a96e",
                padding: "4px 12px",
                fontSize: 12,
                cursor: "pointer",
                fontFamily: "inherit",
              }}
            >
              {["past_due", "unpaid"].includes(sub.status) &&
              sub.plan !== "free"
                ? "Update payment"
                : sub.trial_eligible === false
                  ? "Subscribe"
                  : "Start free trial"}
            </button>
          </div>
        )}

        {/* View content */}

        <main
          style={{
            flex: 1,
            overflow: "auto",
            overflowX: "hidden",
            WebkitOverflowScrolling: "touch",
            scrollbarWidth: "none",
            msOverflowStyle: "none",
          }}
        >
          <ErrorBoundary key={view}>
            {subBanner && (
              <div
                style={{
                  position: "fixed",
                  top: "env(safe-area-inset-top, 0px)",
                  left: 0,
                  right: 0,
                  zIndex: 999,
                  background: "rgba(200,169,110,0.15)",
                  borderBottom: "1px solid rgba(200,169,110,0.3)",
                  padding: "12px 16px",
                  textAlign: "center",
                  fontFamily: "var(--font-sans)",
                  color: "#c8a96e",
                  fontSize: 14,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 16,
                  flexWrap: "wrap",
                }}
              >
                ✦ Welcome to{" "}
                {subBanner.charAt(0).toUpperCase() + subBanner.slice(1)}! Your
                14-day free trial has started.

                <button
                  onClick={() => setSubBanner(null)}
                  style={{
                    background: "transparent",
                    border: "none",
                    color: "#c8a96e",
                    cursor: "pointer",
                    fontSize: 16,
                  }}
                >
                  <Icon name="close" size={16} />
                </button>
              </div>
            )}

            <Suspense
              fallback={
                <div
                  style={{
                    minHeight: "40vh",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "#c8a96e",
                    fontFamily: "var(--font-sans)",
                    fontSize: 16,
                  }}
                >
                  Loading...
                </div>
              }
            >
              <TopbarSlotContext.Provider value={topbarSlot}>
              <ViewRouter
                view={view}
                teamOnly={teamOnly}
                user={user}
                onNavigate={navigate}
                params={navParams}
                team={{
                  embedded: true,
                  workspaces,
                  workspaceId: activeWs?.id,
                  tab: teamTab,
                  onTabChange: handleTeamTabChange,
                  createSignal,
                  onWorkspacesChanged: loadWorkspaces,
                  onWorkspaceCreated: (ws) => {
                    setWorkspaces((prev) => [...(prev || []).filter((w) => w.id !== ws.id), ws]);
                    setActiveWsId(ws.id);
                  },
                  onWorkspaceRemoved: (id) =>
                    setWorkspaces((prev) => (prev || []).filter((w) => w.id !== id)),
                }}
              />
              </TopbarSlotContext.Provider>
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>

      </SplitPane>

      <ConnectionBanner connected={connected} />
    </div>
  );
}