import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

/**
 * The writing surface: where the user writes an entry. ThoughtB's signature component.
 * Paper-like, centered at a readable width, set in the editorial face. Controls live in
 * the footer and stay quiet. See DESIGN.md, "The writing surface".
 */
export default function WritingSurface({ ref, className, header, footer, ...textareaProps }) {
  return (
    <div
      data-slot="writing-surface"
      className={cn(
        "mx-auto flex h-full min-h-0 w-full max-w-3xl flex-col overflow-hidden",
        "rounded-composer border border-border bg-surface-composer",
        className
      )}
    >
      {header && (
        <div className="shrink-0 px-6 pt-6 font-sans text-xs font-medium uppercase tracking-wider text-muted-foreground md:px-10 md:pt-8">
          {header}
        </div>
      )}
      <Textarea
        ref={ref}
        className={cn(
          "field-sizing-fixed min-h-0 flex-1 resize-none overflow-y-auto rounded-none border-0 bg-transparent px-6 pb-4 shadow-none",
          header ? "pt-3 md:pt-4" : "pt-8 md:pt-10",
          "font-editorial text-lg leading-relaxed text-foreground caret-primary placeholder:text-placeholder",
          "focus-visible:border-0 focus-visible:ring-0 dark:bg-transparent md:px-10 md:text-lg"
        )}
        {...textareaProps}
      />
      {footer && <div className="flex shrink-0 items-center justify-between gap-3 px-5 pb-5 pt-2">{footer}</div>}
    </div>
  );
}
