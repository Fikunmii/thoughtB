// Workspace pages, in the order they appear.
export const WORKSPACE_TABS = [
  { tab: "overview", label: "Overview", icon: "overview" },
  { tab: "entries", label: "Shared entries", icon: "entries" },
  { tab: "decisions", label: "Decisions", icon: "decisions" },
  { tab: "tensions", label: "Tensions", icon: "tensions" },
  { tab: "chat", label: "Ask the org", icon: "chat" },
  { tab: "brief", label: "Onboarding brief", icon: "brief" },
  { tab: "settings", label: "Workspace settings", icon: "settings", adminOnly: true },
  { tab: "admin", label: "Admin", icon: "admin", adminOnly: true },
];

export const isAdminRole = (role) => role === "admin" || role === "owner";
