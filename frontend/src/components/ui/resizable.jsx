import * as ResizablePrimitive from "react-resizable-panels";
import { cn } from "@/lib/utils";

function ResizablePanelGroup({ className, ...props }) {
  return <ResizablePrimitive.Group data-slot="resizable-panel-group" className={cn("flex h-full min-h-0 w-full min-w-0", className)} {...props} />;
}

function ResizablePanel(props) {
  return <ResizablePrimitive.Panel data-slot="resizable-panel" {...props} />;
}

function ResizableHandle({ className, ...props }) {
  return (
    <ResizablePrimitive.Separator
      data-slot="resizable-handle"
      className={cn(
        "relative z-10 h-full w-px shrink-0 self-stretch cursor-col-resize bg-[rgba(180,140,80,0.18)] outline-none transition-colors after:absolute after:inset-y-0 after:left-1/2 after:w-2 after:-translate-x-1/2 hover:bg-[#c8a96e] focus-visible:bg-[#c8a96e] active:bg-[#c8a96e]",
        className
      )}
      {...props}
    />
  );
}

export { ResizableHandle, ResizablePanel, ResizablePanelGroup };
