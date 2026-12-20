import * as React from "react";
import { cn } from "@/lib/utils";

/* Use a Card only for a real object boundary (an entry, a tension, a decision).
   Never nest cards; nested surfaces drop one radius step (md -> sm -> xs).
   Pass `interactive` to get the hover shadow. */
function Card({ className, interactive = false, ...props }) {
  return (
    <div
      data-slot="card"
      className={cn(
        "bg-card text-card-foreground border border-border rounded-md p-6 font-sans",
        interactive && "transition-shadow hover:shadow-card",
        className
      )}
      {...props}
    />
  );
}
function CardHeader({ className, ...props }) {
  return <div data-slot="card-header" className={cn("flex flex-col gap-1.5 pb-4", className)} {...props} />;
}
function CardTitle({ className, ...props }) {
  return <div data-slot="card-title" className={cn("text-lg font-semibold tracking-tight leading-none", className)} {...props} />;
}
function CardDescription({ className, ...props }) {
  return <div data-slot="card-description" className={cn("text-sm text-muted-foreground", className)} {...props} />;
}
function CardContent({ className, ...props }) {
  return <div data-slot="card-content" className={cn("text-sm leading-relaxed", className)} {...props} />;
}
function CardFooter({ className, ...props }) {
  return <div data-slot="card-footer" className={cn("flex items-center gap-2 pt-4", className)} {...props} />;
}

export { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter };
