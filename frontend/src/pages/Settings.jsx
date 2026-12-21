import { lazy, Suspense } from "react";
import { cn } from "@/lib/utils";

const Billing = lazy(() => import("./Billing"));
const TherapistMode = lazy(() => import("./TherapistMode"));
const Export = lazy(() => import("./Export"));
const ImportHistory = lazy(() => import("./ImportHistory"));
const DigestSettings = lazy(() => import("./DigestSettings"));
const EmailCapture = lazy(() => import("./EmailCapture"));

// Section ids match the legacy view ids so existing links and shortcuts keep working.
const SETTINGS_SECTIONS = [
  { id: "billing", label: "Plan & billing", group: "Account", Component: Billing },
  { id: "import", label: "Import data", group: "Your data", Component: ImportHistory },
  { id: "export", label: "Export", group: "Your data", Component: Export },
  { id: "share", label: "Sharing", group: "Sharing & email", Component: TherapistMode },
  { id: "digest", label: "Weekly digest", group: "Sharing & email", Component: DigestSettings },
  { id: "email", label: "Email capture", group: "Sharing & email", Component: EmailCapture },
];


export default function Settings({ section, user, onNavigate, teamOnly }) {
  // Workspace-only members have no journal settings of their own: only the plan page.
  const sections = teamOnly ? SETTINGS_SECTIONS.filter((s) => s.id === "billing") : SETTINGS_SECTIONS;
  const active = sections.find((s) => s.id === section) || sections[0];
  const groups = [...new Set(sections.map((s) => s.group))];
  const Active = active.Component;

  return (
    <div className="flex h-full min-h-0 flex-col md:flex-row">
      <nav
        aria-label="Settings sections"
        className="shrink-0 border-b border-border md:w-56 md:overflow-y-auto md:border-b-0 md:border-r"
      >
        {/* Phone: one scrolling row. Desktop: grouped list. */}
        <div className="flex gap-1 overflow-x-auto p-2 md:block md:p-3">
          {groups.map((g) => (
            <div key={g} className="flex gap-1 md:mb-4 md:block">
              <div className="hidden px-2 pb-1 text-xs font-medium text-muted-foreground md:block">{g}</div>
              {sections
                .filter((s) => s.group === g)
                .map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onNavigate(s.id)}
                    aria-current={s.id === active.id ? "page" : undefined}
                    className={cn(
                      "min-h-11 shrink-0 whitespace-nowrap rounded-md px-3 text-left text-sm transition-colors md:block md:w-full",
                      s.id === active.id
                        ? "bg-accent text-foreground"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    )}
                  >
                    {s.label}
                  </button>
                ))}
            </div>
          ))}
        </div>
      </nav>

      <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">
        <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading…</div>}>
          <Active user={user} onNavigate={onNavigate} />
        </Suspense>
      </div>
    </div>
  );
}
