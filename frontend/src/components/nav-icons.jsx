import {
  House, NotebookPen, MessageSquare, Network, GitBranch, History, ArrowLeftRight,
  TrendingUp, BookText, Search, Bell, Upload, Download, Share2, Users, AtSign, Mail,
  CreditCard, Sparkles, LogOut, Plus, Check, LayoutDashboard, FileText, CircleCheck,
  ClipboardList, Settings, ShieldCheck, Building2, X, Menu, PanelLeftClose,
  PanelLeftOpen, ChevronsUpDown, Layers, AudioLines,
} from "lucide-react";

/**
 * One place that maps icon names to icons, so the whole shell (sidebar, header,
 * account menu, workspace tabs) shares a single consistent set: Lucide, 1.75px stroke.
 * To switch icon libraries later (e.g. Phosphor), change only this file.
 */
const ICONS = {
  home: House,
  journal: NotebookPen,
  chat: MessageSquare,
  people: Users,
  graph: Network,
  influence: GitBranch,
  temporal: History,
  contradictions: ArrowLeftRight,
  drift: TrendingUp,
  biography: BookText,
  memory: Layers,
  voicetest: AudioLines,
  search: Search,
  reminders: Bell,
  export: Upload,
  import: Download,
  share: Share2,
  email: AtSign,
  digest: Mail,
  team: Users,
  workspace: Building2,
  billing: CreditCard,
  upgrade: Sparkles,
  logout: LogOut,
  plus: Plus,
  check: Check,
  close: X,
  menu: Menu,
  "sidebar-close": PanelLeftClose,
  "sidebar-open": PanelLeftOpen,
  "chevrons-updown": ChevronsUpDown,
  // workspace tabs
  overview: LayoutDashboard,
  entries: FileText,
  decisions: CircleCheck,
  tensions: ArrowLeftRight,
  brief: ClipboardList,
  settings: Settings,
  admin: ShieldCheck,
};

export function Icon({ name, size = 18, strokeWidth = 1.75, style, ...props }) {
  const Glyph = ICONS[name];
  if (!Glyph) return null;
  return (
    <Glyph
      size={size}
      strokeWidth={strokeWidth}
      aria-hidden="true"
      focusable="false"
      style={{ flexShrink: 0, ...style }}
      {...props}
    />
  );
}
