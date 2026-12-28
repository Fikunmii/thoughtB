import { Icon } from "./nav-icons";
import { useState, useEffect, useRef, useLayoutEffect } from "react";
import { createPortal } from "react-dom";

const PLAN_LABELS = { personal: "Personal", professional: "Professional", team: "Team" };

const GOLD = "#c8a96e";
const MUTED = "var(--muted-foreground)";
const FAINT = "var(--muted-foreground)";

function initialOf(name) {
  return (name || "?").trim().charAt(0).toUpperCase() || "?";
}

function SectionLabel({ children }) {
  return (
    <div
      role="presentation"
      style={{ padding: "10px 16px 4px", color: FAINT, fontSize: 11, letterSpacing: "0.04em" }}
    >
      {children}
    </div>
  );
}

const SETTINGS_VIEW_IDS = ["settings", "billing", "import", "export", "share", "digest", "email"];

function Item({ icon, label, hint, active, danger, onClick }) {
  return (
    <button
      role="menuitem"
      className="tb-menu-item"
      data-active={active ? "true" : "false"}
      onClick={onClick}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        width: "calc(100% - 12px)",
        margin: "0 6px",
        minHeight: 40,
        padding: "8px 10px",
        background: active ? "rgba(180,140,80,0.12)" : "none",
        border: "none",
        color: danger ? "#e07070" : active ? GOLD : MUTED,
        fontSize: 13,
        fontFamily: "inherit",
        textAlign: "left",
        cursor: "pointer",
      }}
    >
      <span style={{ width: 18, display: "grid", placeItems: "center", flexShrink: 0 }}>
        <Icon name={icon} size={17} />
      </span>
      <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        {label}
      </span>
      {hint && <span style={{ fontSize: 11, color: FAINT }}>{hint}</span>}
    </button>
  );
}

function Divider() {
  return <div role="separator" style={{ height: 1, background: "rgba(180,140,80,0.12)", margin: "6px 0" }} />;
}

/**
 * Sidebar footer trigger + account menu.
 *
 * Three kinds of user, decided from `sub` and `workspaces`:
 *  - journal user (own plan, no workspace): Settings section + Log out
 *  - workspace-only member (no own plan): their workspace(s), Upgrade, Log out
 *  - both: Settings section first, then the workspace section under it
 */
export default function AccountMenu({
  user,
  sub,
  workspaces,
  activeWorkspaceId,
  activeView,
  teamOnly,
  collapsed,
  onOpenView,
  onOpenWorkspace,
  onSelectWorkspace,
  onCreateWorkspace,
  onLogout,
  onOpenChange,
}) {
  const [menuState, setMenuState] = useState("closed");
  const [pos, setPos] = useState(null);
  const closeTimerRef = useRef(null);
  const open = menuState === "open";
  useEffect(() => {
    onOpenChange?.(menuState !== "closed");
  }, [menuState]); // eslint-disable-line react-hooks/exhaustive-deps
  const mounted = menuState !== "closed";
  const openMenu = () => { window.clearTimeout(closeTimerRef.current); setMenuState("open"); };
  const closeMenu = () => { window.clearTimeout(closeTimerRef.current); setMenuState("closing"); closeTimerRef.current = window.setTimeout(() => setMenuState("closed"), 160); };
  const triggerRef = useRef(null);
  const menuRef = useRef(null);

  const list = workspaces || [];
  const activeWs = list.find((w) => w.id === activeWorkspaceId) || list[0] || null;
  const ownPlan = sub?.subscribed ? sub.plan : null;
  const planLabel = ownPlan ? PLAN_LABELS[ownPlan] || ownPlan : null;
  const ownsTeamPlan = sub?.plan === "team" && sub?.subscribed;

  // Place the menu above the trigger. Rendered in a portal so the sidebar's overflow never clips it.
  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return;

    const frame = window.requestAnimationFrame(() => {
      if (!triggerRef.current) return;

      const r = triggerRef.current.getBoundingClientRect();
      const width = Math.min(304, window.innerWidth - 16);
      const preferredLeft = collapsed ? r.right + 8 : r.left + 8;
      const left = Math.max(8, Math.min(preferredLeft, window.innerWidth - width - 8));
      const availableAbove = r.top - 24;
      const availableBelow = window.innerHeight - r.bottom - 24;
      const openAbove = availableAbove >= 240 || availableAbove >= availableBelow;
      const maxHeight = Math.max(
        120,
        Math.min(window.innerHeight - 24, openAbove ? availableAbove : availableBelow)
      );

      const verticalPosition = openAbove
        ? { bottom: window.innerHeight - r.top + 8, top: undefined }
        : { top: r.bottom + 8, bottom: undefined };

      setPos({ left, width, maxHeight, ...verticalPosition });
    });

    return () => window.cancelAnimationFrame(frame);
  }, [open, collapsed]);

  useEffect(() => () => window.clearTimeout(closeTimerRef.current), []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (menuRef.current?.contains(e.target) || triggerRef.current?.contains(e.target)) return;
      closeMenu();
    };
    const onKey = (e) => {
      if (e.key === "Escape") {
        closeMenu();
        triggerRef.current?.focus();
      }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const items = [...(menuRef.current?.querySelectorAll('[role="menuitem"]') || [])];
        if (!items.length) return;
        e.preventDefault();
        const i = items.indexOf(document.activeElement);
        const next = e.key === "ArrowDown" ? (i + 1) % items.length : (i - 1 + items.length) % items.length;
        items[next].focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    if (open && pos) menuRef.current?.querySelector('[role="menuitem"]')?.focus();
  }, [open, pos]);

  const act = (fn) => () => {
    closeMenu();
    fn();
  };

  // Secondary line under the name in the trigger.
  const secondary = teamOnly ? activeWs?.name : planLabel || "No plan yet";

  const billingLabel =
    ownPlan === "professional" || ownPlan === "team" ? "Billing & plan" : "Upgrade plan";

  const inWorkspaceView = activeView === "team";

  return (
    <>
      <button
        ref={triggerRef}
        className="tb-account-trigger"
        onClick={() => (open ? closeMenu() : openMenu())}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account menu"
        title={collapsed ? user?.display_name || "Account" : undefined}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          width: "100%",
          minHeight: 52,
          padding: collapsed ? "10px 0" : "10px 18px",
          justifyContent: collapsed ? "center" : "flex-start",
          background: open ? "rgba(180,140,80,0.08)" : "none",
          border: "none",
          borderTop: "1px solid rgba(180,140,80,0.1)",
          cursor: "pointer",
          fontFamily: "inherit",
          textAlign: "left",
        }}
      >
        <span
          aria-hidden="true"
          style={{
            width: 28,
            height: 28,
            borderRadius: "50%",
            flexShrink: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "rgba(200,169,110,0.16)",
            border: "1px solid rgba(200,169,110,0.35)",
            color: GOLD,
            fontSize: 13,
            fontStyle: "italic",
          }}
        >
          {initialOf(user?.display_name)}
        </span>
        {!collapsed && (
          <>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span
                style={{ display: "block", color: "#e8dcc8", fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
              >
                {user?.display_name}
              </span>
              {secondary && (
                <span
                  style={{ display: "block", color: FAINT, fontSize: 11, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                >
                  {secondary}
                </span>
              )}
            </span>
            <span aria-hidden="true" style={{ color: FAINT, display: "grid", placeItems: "center" }}>
              <Icon name="chevrons-updown" size={15} />
            </span>
          </>
        )}
      </button>

      {mounted &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label="Account"
            aria-hidden={!open}
            inert={!open}
            data-state={menuState}
            style={{
              position: "fixed",
              left: pos?.left ?? 8,
              top: pos?.top,
              bottom: pos?.bottom,
              width: pos?.width ?? "min(304px, calc(100vw - 16px))",
              maxWidth: "calc(100vw - 16px)",
              maxHeight: pos?.maxHeight ?? "calc(100dvh - 24px)",
              overflowY: "auto",
              visibility: pos ? "visible" : "hidden",
              zIndex: 400,
              padding: "6px 0",
              background: "rgba(21,19,15,0.985)",
              backdropFilter: "blur(18px)",
              WebkitBackdropFilter: "blur(18px)",
              border: "1px solid rgba(180,140,80,0.28)",
              borderRadius: 12,
              boxShadow: "0 24px 64px rgba(0,0,0,0.58), 0 4px 14px rgba(0,0,0,0.24)",
              animation: menuState === "closing" ? "tb-menu-exit 140ms cubic-bezier(0.4, 0, 1, 1) both" : "tb-menu-enter 180ms cubic-bezier(0.16, 1, 0.3, 1) both",
              transformOrigin: "bottom left",
              pointerEvents: open ? "auto" : "none",
              fontFamily: "var(--font-sans)",
            }}
          >
            {/* Identity */}
            <div style={{ padding: "6px 16px 8px" }}>
              <div style={{ color: "#e8dcc8", fontSize: 14, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {user?.display_name}
              </div>
              {user?.email && (
                <div style={{ color: FAINT, fontSize: 11, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {user.email}
                </div>
              )}
              {!teamOnly && (
                <div style={{ color: MUTED, fontSize: 11, marginTop: 4 }}>{planLabel ? `${planLabel} plan` : "No active plan"}</div>
              )}
            </div>

            {/* Workspace-only members: workspace list first */}
            {teamOnly && list.length > 1 && (
              <>
                <Divider />
                <SectionLabel>Your workspaces</SectionLabel>
                {list.map((w) => (
                  <Item
                    key={w.id}
                    icon={w.id === activeWs?.id ? "check" : "workspace"}
                    label={w.name}
                    active={w.id === activeWs?.id}
                    onClick={act(() => onSelectWorkspace(w.id))}
                  />
                ))}
              </>
            )}

            {/* Journal: Settings, Workspace, plan */}
            {!teamOnly && (
              <>
                <Divider />
                <Item
                  icon="settings"
                  label="Settings"
                  active={SETTINGS_VIEW_IDS.includes(activeView)}
                  onClick={act(() => onOpenView("settings"))}
                />
                {(list.length > 0 || ownsTeamPlan) && (
                  <Item
                    icon="workspace"
                    label="Workspace"
                    hint={activeWs?.name}
                    active={inWorkspaceView}
                    onClick={act(() => (activeWs ? onOpenWorkspace("overview") : onCreateWorkspace()))}
                  />
                )}
                {list.length > 1 &&
                  list.map((w) => (
                    <Item
                      key={w.id}
                      icon={w.id === activeWs?.id ? "check" : "workspace"}
                      label={w.name}
                      active={false}
                      onClick={act(() => onSelectWorkspace(w.id))}
                    />
                  ))}
                {ownsTeamPlan && <Item icon="plus" label="New workspace" onClick={act(onCreateWorkspace)} />}
                {billingLabel === "Upgrade plan" && (
                  <>
                    <Divider />
                    <Item icon="upgrade" label="Upgrade plan" onClick={act(() => onOpenView("billing"))} />
                  </>
                )}
              </>
            )}

            {/* Workspace-only members can move to their own plan */}
            {teamOnly && (
              <>
                <Divider />
                <Item
                  icon="upgrade"
                  label="Upgrade to Personal or Professional"
                  active={activeView === "billing"}
                  onClick={act(() => onOpenView("billing"))}
                />
              </>
            )}

            <Divider />
            <Item icon="logout" label="Log out" danger onClick={act(onLogout)} />
          </div>,
          document.body
        )}
    </>
  );
}
