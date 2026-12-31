import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter,
  DialogHeader, DialogTitle,
} from "@/components/ui/dialog";

/**
 * Shared rename dialog (shadcn Dialog + Input) styled with the ThoughtB surface.
 * Used for journal entries and chat conversations.
 */
export default function RenameDialog({
  open, onOpenChange, title, description, label = "Title", value, onChange,
  onSubmit, onCancel, saving = false, error = "", placeholder = "", inputLabel, maxLength = 80,
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="tb-dialog-surface gap-5 p-6 sm:max-w-md">
        <DialogHeader className="gap-1.5">
          <DialogTitle className="text-lg font-medium leading-snug">{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="grid gap-5">
          <div className="grid gap-2">
            <div className="flex items-baseline justify-between text-[11px] tracking-wide" style={{ color: "var(--muted-foreground)" }}>
              <label htmlFor="tb-rename-title" className="uppercase tracking-[0.1em]">{label}</label>
              <span aria-hidden="true">{value.length}/{maxLength}</span>
            </div>
            <Input
              id="tb-rename-title"
              autoFocus
              maxLength={maxLength}
              value={value}
              onChange={(e) => onChange(e.target.value)}
              onFocus={(e) => e.target.select()}
              placeholder={placeholder}
              aria-label={inputLabel || label}
              className="tb-dialog-input px-3.5"
            />
            {error && <p className="text-sm" style={{ color: "#e07070" }}>{error}</p>}
          </div>
          <DialogFooter className="-mx-6 -mb-6 px-6 py-4">
            <Button type="button" variant="ghost" className="h-9 px-4" disabled={saving} onClick={onCancel}>
              Cancel
            </Button>
            <Button type="submit" className="h-9 px-4" disabled={saving || !value.trim()}>
              {saving ? "Saving…" : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
