import { useState } from "react";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuPortal, DropdownMenuSeparator, DropdownMenuShortcut, DropdownMenuSub, DropdownMenuSubContent,
  DropdownMenuSubTrigger, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  MoreHorizontal, Pencil, Trash2, Pin, PinOff, Archive, RotateCcw, Copy, FolderInput,
} from "lucide-react";
import { C, fmtDate } from "./shared";

// Look and feel comes from the shared .tb-menu-* classes in index.css (same as AccountMenu).
const ROW = "tb-menu-row";
const HINT = "tb-menu-hint";
const SEP = "tb-menu-sep";

function menuHeading(entry) {
  const text = (entry.title || entry.excerpt || entry.content || "").trim().replace(/\s+/g, " ");
  return text ? text.slice(0, 60) : "Journal entry";
}

/**
 * One row in the journal browser. The ⋯ menu mirrors ChatGPT's chat menu:
 * Pin, Rename, Copy text, Move to folder, Archive, Delete. Right-click opens it too.
 */
const notProcessed = e =>
  e.extraction_status === "failed" || e.extraction_failed ? " · Not processed"
  : e.extraction_status === "pending" ? " · Waiting" : "";

export default function EntryRow({
  entry, isActive, archivedView, folders,
  onOpen, onTogglePin, onRename, onCopy, onMove, onArchive, onRestore, onDelete, onHover,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const excerpt = entry.excerpt || entry.content?.slice(0, 100) || "";

  return (
    <div
      className="tb-entry"
      data-entry-id={entry.id}
      role="button"
      tabIndex={0}
      aria-current={isActive ? "true" : undefined}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(); }
      }}
      onContextMenu={(e) => { e.preventDefault(); setMenuOpen(true); }}
      onMouseEnter={() => onHover?.(entry.id)}
      onMouseLeave={() => onHover?.(null)}
      onFocus={(e) => { if (e.target === e.currentTarget) onHover?.(entry.id); }}
      onBlur={(e) => { if (e.target === e.currentTarget) onHover?.(null); }}
      style={{
        padding: "12px 16px 12px 14px",
        borderBottom: `1px solid ${C.border}`,
        cursor: "pointer",
        background: isActive ? "color-mix(in srgb, var(--primary) 12%, transparent)" : "transparent",
        borderLeft: isActive ? `2px solid ${C.gold}` : "2px solid transparent",
        transition: "all 0.15s",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 4 }}>
        <span style={{
          display: "flex", alignItems: "center", gap: 6,
          color: isActive ? C.gold : C.goldMuted, fontSize: 11, letterSpacing: "0.06em",
        }}>
          {entry.pinned && <Pin size={11} aria-label="Pinned" style={{ flexShrink: 0 }} />}
          {entry.date_source === "unknown" ? "Date unknown" : fmtDate(entry.created_at)}{notProcessed(entry)}
        </span>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{ color: C.textMuted, fontSize: 10 }}>{entry.word_count}w</span>
          <div onClick={(e) => e.stopPropagation()}>
            <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="tb-more"
                  aria-label="Journal entry actions"
                  title="Entry actions"
                  onClick={(e) => e.stopPropagation()}
                  style={{
                    display: "grid", placeItems: "center", width: 28, height: 28,
                    border: "1px solid transparent", borderRadius: 6,
                    background: "transparent", color: C.textMuted, cursor: "pointer",
                  }}
                >
                  <MoreHorizontal size={16} />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                sideOffset={5}
                className="tb-menu-surface w-64"
                onClick={(e) => e.stopPropagation()}
              >
                <DropdownMenuLabel className="tb-menu-head normal-case tracking-normal">
                  <div className="tb-menu-head-title">{menuHeading(entry)}</div>
                  <div className="tb-menu-head-sub">
                    {entry.date_source === "unknown" ? "Date unknown" : fmtDate(entry.created_at)}{notProcessed(entry)}{entry.pinned ? " · Pinned" : ""}{entry.archived ? " · Archived" : ""}
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator className={SEP} />
                {!archivedView && (
                  <>
                    <DropdownMenuItem className={ROW} onSelect={onTogglePin}>
                      {entry.pinned ? <PinOff size={15} /> : <Pin size={15} />}
                      {entry.pinned ? "Unpin" : "Pin"}
                      <DropdownMenuShortcut className={HINT}>P</DropdownMenuShortcut>
                    </DropdownMenuItem>
                    <DropdownMenuItem className={ROW} onSelect={onRename}>
                      <Pencil size={15} /> Rename
                      <DropdownMenuShortcut className={HINT}>R</DropdownMenuShortcut>
                    </DropdownMenuItem>
                  </>
                )}
                <DropdownMenuItem className={ROW} onSelect={onCopy}>
                  <Copy size={15} /> Copy text
                </DropdownMenuItem>
                {!archivedView && (
                  <>
                    <DropdownMenuSeparator className={SEP} />
                    <DropdownMenuSub>
                      <DropdownMenuSubTrigger className={ROW}>
                        <FolderInput size={15} /> Move to folder
                      </DropdownMenuSubTrigger>
                      <DropdownMenuPortal>
                        <DropdownMenuSubContent className="tb-menu-surface w-52">
                        <DropdownMenuItem className={ROW} onSelect={() => onMove(null)}>
                          Unfiled
                        </DropdownMenuItem>
                        {folders.length > 0 && <DropdownMenuSeparator className={SEP} />}
                        {folders.map((f) => (
                          <DropdownMenuItem key={f.id} className={ROW} onSelect={() => onMove(f.id)}>
                            <span className="truncate">{f.name}</span>
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuSubContent>
                      </DropdownMenuPortal>
                    </DropdownMenuSub>
                    <DropdownMenuItem className={ROW} onSelect={onArchive}>
                      <Archive size={15} /> Archive
                      <DropdownMenuShortcut className={HINT}>A</DropdownMenuShortcut>
                    </DropdownMenuItem>
                  </>
                )}
                {archivedView && (
                  <DropdownMenuItem className={ROW} onSelect={onRestore}>
                    <RotateCcw size={15} /> Restore
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator className={SEP} />
                <DropdownMenuItem className={ROW} variant="destructive" onSelect={onDelete}>
                  <Trash2 size={15} /> Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </div>
      {entry.title ? (
        <div style={{ color: C.text, fontSize: 13, lineHeight: 1.45, fontWeight: 600, marginBottom: excerpt ? 3 : 0 }}>
          {entry.title}
        </div>
      ) : null}
      {excerpt && (
        <div style={{ color: entry.title ? C.textMuted : C.text, fontSize: 13, lineHeight: 1.5, fontStyle: entry.title ? "normal" : "italic" }}>
          {excerpt}{excerpt.length >= 280 ? "…" : ""}
        </div>
      )}
      {entry.concepts?.length > 0 && (
        <div style={{ marginTop: 6, display: "flex", flexWrap: "wrap", gap: 3 }}>
          {entry.concepts.slice(0, 3).map(c => (
            <span key={c} style={{ fontSize: 10, color: C.goldMuted }}>◎ {c}</span>
          ))}
        </div>
      )}
    </div>
  );
}
