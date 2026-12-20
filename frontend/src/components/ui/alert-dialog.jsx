import * as React from "react";
import { cn } from "@/lib/utils";
import { AlertDialog as AlertDialogPrimitive } from "radix-ui";
import { Button } from "@/components/ui/button";

function AlertDialog({ ...props }) {
    return <AlertDialogPrimitive.Root data-slot="alert-dialog" {...props}/>;
}
function AlertDialogTrigger({ ...props }) {
    return <AlertDialogPrimitive.Trigger data-slot="alert-dialog-trigger" {...props}/>;
}
function AlertDialogPortal({ ...props }) {
    return <AlertDialogPrimitive.Portal data-slot="alert-dialog-portal" {...props}/>;
}
function AlertDialogOverlay({ className, ...props }) {
    return (<AlertDialogPrimitive.Overlay data-slot="alert-dialog-overlay" className={cn("data-open:animate-in data-closed:animate-out data-closed:fade-out-0 data-open:fade-in-0 bg-black/70 duration-150 supports-backdrop-filter:backdrop-blur-sm fixed inset-0 isolate z-50", className)} {...props}/>);
}
function AlertDialogContent({ className, ...props }) {
    return (<AlertDialogPortal>
      <AlertDialogOverlay />
      <AlertDialogPrimitive.Content data-slot="alert-dialog-content" className={cn("bg-popover text-popover-foreground data-open:animate-in data-closed:animate-out data-closed:fade-out-0 data-open:fade-in-0 data-closed:zoom-out-95 data-open:zoom-in-95 ring-foreground/10 font-sans grid max-w-[calc(100%-2rem)] gap-4 rounded-modal p-5 text-sm shadow-modal ring-1 duration-150 sm:max-w-sm fixed top-1/2 left-1/2 z-50 w-full -translate-x-1/2 -translate-y-1/2 outline-none", className)} {...props}/>
    </AlertDialogPortal>);
}
function AlertDialogHeader({ className, ...props }) {
    return (<div data-slot="alert-dialog-header" className={cn("gap-2 flex flex-col", className)} {...props}/>);
}
function AlertDialogFooter({ className, ...props }) {
    return (<div data-slot="alert-dialog-footer" className={cn("bg-muted/50 -mx-5 -mb-5 rounded-b-modal border-t p-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end", className)} {...props}/>);
}
function AlertDialogTitle({ className, ...props }) {
    return (<AlertDialogPrimitive.Title data-slot="alert-dialog-title" className={cn("text-base leading-none font-medium", className)} {...props}/>);
}
function AlertDialogDescription({ className, ...props }) {
    return (<AlertDialogPrimitive.Description data-slot="alert-dialog-description" className={cn("text-muted-foreground text-sm", className)} {...props}/>);
}
function AlertDialogAction({ className, variant = "default", size = "default", ...props }) {
    return (<Button variant={variant} size={size} asChild>
      <AlertDialogPrimitive.Action data-slot="alert-dialog-action" className={cn(className)} {...props}/>
    </Button>);
}
function AlertDialogCancel({ className, variant = "outline", size = "default", ...props }) {
    return (<Button variant={variant} size={size} asChild>
      <AlertDialogPrimitive.Cancel data-slot="alert-dialog-cancel" className={cn(className)} {...props}/>
    </Button>);
}
export { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogOverlay, AlertDialogPortal, AlertDialogTitle, AlertDialogTrigger, };
