// Workspace pages, in the order they appear.
export const WORKSPACE_TABS = [
  { tab: "overview", label: "Overview", icon: "⬡" },
  { tab: "entries", label: "Shared entries", icon: "◈" },
  { tab: "decisions", label: "Decisions", icon: "✦" },
  { tab: "tensions", label: "Tensions", icon: "⟷" },
  { tab: "chat", label: "Ask the org", icon: "☰" },
  { tab: "brief", label: "Onboarding brief", icon: "≡" },
  { tab: "settings", label: "Workspace settings", icon: "⚙", adminOnly: true },
  { tab: "admin", label: "Admin", icon: "◑", adminOnly: true },
];

export const isAdminRole = (role) => role === "admin" || role === "owner";
