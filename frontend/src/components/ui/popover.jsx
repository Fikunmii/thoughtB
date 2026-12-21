import * as React from "react";
import { cn } from "@/lib/utils";
import { Popover as PopoverPrimitive } from "radix-ui";

function Popover({ ...props }) {
    return <PopoverPrimitive.Root data-slot="popover" {...props}/>;
}
function PopoverTrigger({ ...props }) {
    return <PopoverPrimitive.Trigger data-slot="popover-trigger" {...props}/>;
}
function PopoverAnchor({ ...props }) {
    return <PopoverPrimitive.Anchor data-slot="popover-anchor" {...props}/>;
}
function PopoverContent({ className, align = "center", sideOffset = 4, ...props }) {
    return (<PopoverPrimitive.Portal>
      <PopoverPrimitive.Content data-slot="popover-content" align={align} sideOffset={sideOffset} collisionPadding={12} className={cn("bg-popover text-popover-foreground data-open:animate-in data-closed:animate-out data-closed:fade-out-0 data-open:fade-in-0 data-closed:zoom-out-95 data-open:zoom-in-95 ring-foreground/10 z-50 w-72 origin-(--radix-popover-content-transform-origin) rounded-overlay p-2 text-sm shadow-popover ring-1 outline-hidden duration-100", className)} {...props}/>
    </PopoverPrimitive.Portal>);
}
export { Popover, PopoverAnchor, PopoverContent, PopoverTrigger };
