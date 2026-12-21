import * as React from "react";
import { cva } from "class-variance-authority";
import { cn } from "@/lib/utils";

// Static labels, not controls: small radius, so they never read as pressable (see DESIGN.md).
const badgeVariants = cva(
  "inline-flex w-fit shrink-0 items-center gap-1 whitespace-nowrap rounded-xs border border-transparent px-2 py-0.5 font-sans text-xs font-medium [&>svg]:size-3",
  {
    variants: {
      variant: {
        default: "bg-muted text-foreground",
        outline: "border-border text-muted-foreground",
        primary: "bg-primary/15 text-primary",
        success: "bg-success/10 text-success",
        info: "bg-info/10 text-info",
        warning: "bg-warning/10 text-warning",
        destructive: "bg-destructive/10 text-destructive",
      },
    },
    defaultVariants: { variant: "default" },
  }
);

function Badge({ className, variant, ...props }) {
  return <span data-slot="badge" data-variant={variant ?? "default"} className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge };
