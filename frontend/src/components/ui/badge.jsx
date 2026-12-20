import * as React from "react";
import { cva } from "class-variance-authority";
import { Slot } from "radix-ui";
import { cn } from "@/lib/utils";

/* Badges are static labels: rounded-xs so they never read as pressable controls
   (buttons are rounded-full). Colour variants communicate state only. */
const badgeVariants = cva(
  "inline-flex w-fit shrink-0 items-center justify-center gap-1 rounded-xs border border-transparent px-2 py-0.5 text-xs font-medium tracking-wide whitespace-nowrap font-sans [&>svg]:size-3 [&>svg]:pointer-events-none",
  {
    variants: {
      variant: {
        secondary: "bg-muted text-foreground",
        outline: "border-border text-muted-foreground",
        success: "bg-success/10 text-success",
        info: "bg-info/10 text-info",
        warning: "bg-warning/10 text-warning",
        destructive: "bg-destructive/10 text-destructive",
      },
    },
    defaultVariants: { variant: "secondary" },
  }
);

function Badge({ className, variant = "secondary", asChild = false, ...props }) {
  const Comp = asChild ? Slot.Root : "span";
  return <Comp data-slot="badge" data-variant={variant} className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge };
