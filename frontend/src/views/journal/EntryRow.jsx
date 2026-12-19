import { useState } from "react";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator,
  DropdownMenuShortcut, DropdownMenuSub, DropdownMenuSubContent,
  DropdownMenuSubTrigger, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  MoreHorizontal, Pencil, Trash2, Pin, PinOff, Archive, RotateCcw, Copy, FolderInput,
} from "lucide-react";
import { C, fmtDate } from "./shared";

const ITEM = "cursor-pointer gap-2 focus:bg-[#302a20] focus:text-[#f1e5d1]";
const BOX  = "border border-[#393328] bg-[#191711] text-[#e8dcc8] shadow-xl";

/**
 * One row in the journal browser. The ⋯ menu mirrors ChatGPT's chat menu:
 * Pin, Rename, Copy text, Move to folder, Archive, Delete. Right-click opens it too.
 */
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
        padding: "12px 16px",
        borderBottom: `1px solid ${C.border}`,
        cursor: "pointer",
        background: isActive ? C.goldFaint : "transparent",
        borderLeft: isActive ? `3px solid ${C.gold}` : "3px solid transparent",
        transition: "all 0.15s",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 4 }}>
        <span style={{
          display: "flex", alignItems: "center", gap: 6,
          color: isActive ? C.gold : C.goldMuted, fontSize: 11, letterSpacing: "0.06em",
        }}>
          {entry.pinned && <Pin size={11} aria-label="Pinned" style={{ flexShrink: 0 }} />}
          {fmtDate(entry.created_at)}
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
                className={`w-56 ${BOX}`}
                onClick={(e) => e.stopPropagation()}
              >
                {!archivedView && (
                  <>
                    <DropdownMenuItem className={ITEM} onSelect={onTogglePin}>
                      {entry.pinned ? <PinOff size={15} /> : <Pin size={15} />}
                      {entry.pinned ? "Unpin" : "Pin"}
                      <DropdownMenuShortcut>P</DropdownMenuShortcut>
                    </DropdownMenuItem>
                    <DropdownMenuItem className={ITEM} onSelect={onRename}>
                      <Pencil size={15} /> Rename
                      <DropdownMenuShortcut>R</DropdownMenuShortcut>
                    </DropdownMenuItem>
                  </>
                )}
                <DropdownMenuItem className={ITEM} onSelect={onCopy}>
                  <Copy size={15} /> Copy text
                </DropdownMenuItem>
                {!archivedView && (
                  <>
                    <DropdownMenuSeparator className="bg-[#393328]" />
                    <DropdownMenuSub>
                      <DropdownMenuSubTrigger className={ITEM}>
                        <FolderInput size={15} /> Move to folder
                      </DropdownMenuSubTrigger>
                      <DropdownMenuSubContent className={`w-48 ${BOX}`}>
                        <DropdownMenuItem className={ITEM} onSelect={() => onMove(null)}>
                          Unfiled
                        </DropdownMenuItem>
                        {folders.length > 0 && <DropdownMenuSeparator className="bg-[#393328]" />}
                        {folders.map((f) => (
                          <DropdownMenuItem key={f.id} className={ITEM} onSelect={() => onMove(f.id)}>
                            <span className="truncate">{f.name}</span>
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuSubContent>
                    </DropdownMenuSub>
                    <DropdownMenuItem className={ITEM} onSelect={onArchive}>
                      <Archive size={15} /> Archive
                      <DropdownMenuShortcut>A</DropdownMenuShortcut>
                    </DropdownMenuItem>
                  </>
                )}
                {archivedView && (
                  <DropdownMenuItem className={ITEM} onSelect={onRestore}>
                    <RotateCcw size={15} /> Restore
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator className="bg-[#393328]" />
                <DropdownMenuItem
                  className="cursor-pointer gap-2 text-red-400 focus:bg-red-950/40 focus:text-red-300"
                  onSelect={onDelete}
                >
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
